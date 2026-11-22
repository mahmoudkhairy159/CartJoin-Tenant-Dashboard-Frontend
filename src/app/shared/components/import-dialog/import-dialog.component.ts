import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxChange, MatCheckboxModule } from '@angular/material/checkbox';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, Subscription } from 'rxjs';

import { ExportJobService, ExportJobState } from '@core/api/export-job.service';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { ApiError } from '@core/models/api-error.model';
import { IMPORT_TEMPLATE_PERMISSIONS } from '@features/import-templates/import-templates.permissions';
import { ImportTemplatesApiService } from '@features/import-templates/services/import-templates-api.service';
import {
  ExportJobStatusResponse,
  ImportDispatch,
  ImportPreviewDispatch,
} from '@domain/models/export-job.model';
import {
  ADMIN_IMPORT_EXTENSIONS,
  validateAdminImportFile,
} from '@shared/validators/admin-auth.validators';

/**
 * Structurally identical to the feature's `ImportAdminsPayload`; kept local so the
 * shared dialog does not depend on a feature module. The host supplies the API
 * (backed by `AdminsApiService`) through `MAT_DIALOG_DATA`.
 */
export interface ImportDialogPayload {
  file: File;
  chunk_size?: number;
  override?: 0 | 1;
}

export interface ImportDialogApi {
  startImport(payload: ImportDialogPayload): Observable<ImportDispatch | undefined>;
  startImportValidation(
    payload: ImportDialogPayload,
  ): Observable<ImportPreviewDispatch | undefined>;
  importValidationStatus(jobId: string): Observable<ExportJobStatusResponse | undefined>;
}

/** What a client-side spreadsheet check can reject a file for. */
export type ImportFileValidationFailure = 'invalidExtension' | 'tooLarge';

export interface ImportDialogData {
  api: ImportDialogApi;
  /** Dialog title; lets each feature name its own resource instead of "administrators". */
  titleKey?: string;
  /** Override-checkbox label, for the same reason as {@link titleKey}. */
  overrideLabelKey?: string;
  /**
   * The client-side file check. Defaults to the admins rules; a resource whose
   * `ImportRequest` allows a different size or extension set passes its own so
   * the dialog can never silently enforce another feature's limits.
   */
  fileValidator?: (file: File) => ImportFileValidationFailure | null;
  /**
   * Job Center label id for the validation job (it would key `jobs.resources.*`,
   * but no Job Center screen exists here — see `JobRegistryService`). Optional:
   * without it the dialog registers under `admins`, matching its default copy.
   * Registration is a side effect only — the validation flow is unchanged.
   */
  resourceKey?: string;
  /**
   * `GET /import-templates/{key}` key for the starter spreadsheet, when the
   * backend ships one. `ImportTemplateController::TEMPLATES` covers `users`,
   * `admins`, `tenants` and `tenant-admins` only — a resource without a template
   * omits this and the dialog renders no download affordance, rather than
   * offering a link that would 404.
   */
  templateKey?: string;
}

const IMPORT_CHUNK_SIZE_DEFAULT = 500;

/**
 * Spreadsheet import in Tagus's `.create-dialog-box` chrome. The drop zone is
 * composed from Tagus form tokens (input border, radius, icon); the state
 * machine (dry-run validation → poll → preview → fire-and-forget import) is
 * unchanged.
 */
@Component({
  selector: 'app-import-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatButtonModule,
    MatCheckboxModule,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatFormFieldModule,
    MatInputModule,
    TranslatePipe,
  ],
  template: `
    <div class="create-dialog-box app-dialog">
      <div mat-dialog-title class="title d-flex align-items-center justify-content-space-between">
        <h4 class="mb-0">{{ data.titleKey ?? 'export.import.title' | translate }}</h4>
        <button
          type="button"
          class="close-btn bg-transparent p-0 border-none"
          [attr.aria-label]="'dialog.close' | translate"
          (click)="close()"
        >
          <i class="ri-close-fill" aria-hidden="true"></i>
        </button>
      </div>

      <div mat-dialog-content>
        <div class="app-dialog__form">
          @if (canDownloadTemplate()) {
            <p class="app-dialog__template">
              <i class="ri-file-excel-2-line" aria-hidden="true"></i>
              <span>{{ 'export.import.template.hint' | translate }}</span>
              <button
                type="button"
                class="app-dialog__template-link"
                data-testid="import-template-download"
                [disabled]="templateDownloading()"
                (click)="downloadTemplate()"
              >
                {{
                  (templateDownloading()
                    ? 'export.import.template.downloading'
                    : 'export.import.template.action'
                  ) | translate
                }}
              </button>
            </p>

            @if (templateError(); as failure) {
              <p class="app-field-error" role="alert" data-testid="import-template-error">
                {{ failure | translate }}
              </p>
            }
          }

          <div class="tagus-form-group without-icon">
            <label class="app-field-label" [for]="fileInputId">
              {{ 'export.import.file.label' | translate }}
            </label>

            <div
              class="app-dialog__drop"
              [class.is-invalid]="fileError()"
              (dragover)="onDragOver($event)"
              (dragleave)="onDragLeave($event)"
              (drop)="onDrop($event)"
            >
              <input
                type="file"
                class="app-dialog__file-input"
                [id]="fileInputId"
                data-testid="import-file-input"
                [accept]="accept"
                (change)="onFileChange($event)"
              />
              <i class="ri-upload-cloud-2-line" aria-hidden="true"></i>
              <p class="app-dialog__prompt">{{ 'export.import.file.prompt' | translate }}</p>
              <p class="app-dialog__hint">{{ 'export.import.file.hint' | translate }}</p>
            </div>

            @if (file(); as chosen) {
              <p class="app-dialog__chosen">
                <span class="app-dialog__chosen-name">{{ chosen.name }}</span>
                <span class="app-dialog__chosen-size">{{ readableSize(chosen.size) }}</span>
                <button
                  type="button"
                  class="app-dialog__remove"
                  data-testid="import-file-remove"
                  (click)="removeFile()"
                >
                  {{ 'export.import.file.remove' | translate }}
                </button>
              </p>
            }

            @if (fileError(); as failure) {
              <p class="app-field-error" role="alert" data-testid="import-file-error">
                {{ failure | translate }}
              </p>
            }
          </div>

          <div class="app-dialog__options">
            <div class="tagus-form-group without-icon app-dialog__chunk">
              <mat-form-field appearance="fill">
                <mat-label>{{ 'export.import.fields.chunkSize' | translate }}</mat-label>
                <input
                  matInput
                  type="number"
                  min="10"
                  max="1000"
                  [value]="chunkSize()"
                  (input)="onChunkSizeInput($event)"
                />
              </mat-form-field>
            </div>

            <mat-checkbox
              class="gray-color"
              [checked]="override()"
              (change)="onOverrideChange($event)"
            >
              {{ data.overrideLabelKey ?? 'export.import.fields.override' | translate }}
            </mat-checkbox>
          </div>

          @if (chunkSizeError(); as failure) {
            <p class="app-field-error" role="alert" data-testid="import-chunk-error">
              {{ failure | translate }}
            </p>
          }

          @if (validationState(); as state) {
            <div class="app-dialog__status" data-testid="import-validation-status">
              @switch (state.phase) {
                @case ('starting') {
                  <span class="app-dialog__spinner" aria-hidden="true"></span>
                  <span>{{ 'export.import.phase.starting' | translate }}</span>
                }
                @case ('polling') {
                  <span class="app-dialog__spinner" aria-hidden="true"></span>
                  <span>
                    {{ 'export.import.phase.polling' | translate }} —
                    {{ statusLabel(state) | translate }}
                  </span>
                }
                @case ('ready') {
                  <span>
                    <i class="ri-checkbox-circle-line" aria-hidden="true"></i>
                    {{ 'export.import.phase.ready' | translate }}
                  </span>
                }
                @case ('failed') {
                  <span class="app-field-error">{{ failureMessage(state) | translate }}</span>
                }
                @case ('expired') {
                  <span class="app-field-error">{{ failureMessage(state) | translate }}</span>
                }
                @case ('timeout') {
                  <span class="app-field-error">
                    {{ 'export.import.phase.timeout' | translate }}
                  </span>
                  <button
                    mat-flat-button
                    class="action-button app-pressable action-button--secondary small gray"
                    type="button"
                    data-testid="import-validation-recheck"
                    (click)="recheckValidation()"
                  >
                    {{ 'export.actions.recheck' | translate }}
                  </button>
                }
              }
            </div>
          }

          @if (previewRows(); as rows) {
            @if (rows.length > 0) {
              <div class="app-dialog__preview" data-testid="import-preview">
                <h3>{{ 'export.import.preview.title' | translate }}</h3>
                <dl class="app-dialog__preview-list">
                  @for (row of rows; track row.key) {
                    <div class="app-dialog__preview-row">
                      <dt>{{ row.label }}</dt>
                      <dd>{{ row.value }}</dd>
                    </div>
                  }
                </dl>
              </div>
            } @else {
              <p class="muted-color">{{ 'export.import.preview.empty' | translate }}</p>
            }
          }

          @if (importDispatch(); as dispatch) {
            <p class="app-dialog__dispatched" data-testid="import-dispatched">
              <i class="ri-information-line" aria-hidden="true"></i>
              {{ 'export.import.dispatched.message' | translate }}
            </p>
          }

          @if (importError(); as failure) {
            <p class="app-field-error" role="alert">{{ failure | translate }}</p>
          }
        </div>
      </div>

      <mat-dialog-actions align="end">
        <button
          mat-flat-button
          class="action-button app-pressable action-button--secondary small gray"
          type="button"
          (click)="close()"
        >
          {{ 'export.import.actions.close' | translate }}
        </button>
        <button
          mat-flat-button
          class="action-button app-pressable action-button--secondary small gray"
          type="button"
          data-testid="import-validate"
          [disabled]="!canSubmit() || validationBusy()"
          (click)="validateFile()"
        >
          <i class="ri-file-search-line" aria-hidden="true"></i>
          {{ 'export.import.actions.validate' | translate }}
        </button>
        <button
          mat-flat-button
          class="action-button app-pressable action-button--primary small tagus"
          type="button"
          data-testid="import-submit"
          [disabled]="!canSubmit() || importing()"
          (click)="importFile()"
        >
          <i class="ri-upload-2-line" aria-hidden="true"></i>
          {{ 'export.import.actions.import' | translate }}
        </button>
      </mat-dialog-actions>
    </div>
  `,
  styles: `
    .app-dialog__form {
      display: grid;
      gap: 20px;
      min-width: 0;
    }

    .app-field-error {
      margin: 8px 0 0;
      color: var(--dangerColor);
      font-size: var(--cj-text-sm);
    }

    .app-dialog__template {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
      margin: 0;
      padding: 12px 15px;
      border: 1px solid var(--appBorderColor);
      border-radius: 8px;
      color: var(--paragraphColor);
      font-size: var(--cj-text-md);
    }

    .app-dialog__template i {
      color: var(--heraBlueColor);
      font-size: 1.125rem;
      line-height: 1;
    }

    .app-dialog__template-link {
      /* A button, not an anchor: the download route needs the bearer token, so
         it can never be a plain href. Styled as a link to read as one. */
      margin-inline-start: auto;
      padding: 0;
      color: var(--heraBlueColor);
      background: none;
      border: none;
      font: inherit;
      font-weight: 500;
      text-decoration: underline;
      cursor: pointer;
    }

    .app-dialog__template-link:disabled {
      opacity: 0.5;
      cursor: progress;
    }

    /* Tagus input tokens: var(--appControlBorderColor) border, 10px radius, hera blue focus. */
    .app-dialog__drop {
      position: relative;
      display: grid;
      justify-items: center;
      gap: 4px;
      padding: 20px 25px;
      text-align: center;
      border: 1px dashed var(--appControlBorderColor);
      border-radius: 12px;
      transition:
        border-color var(--app-motion-duration) var(--app-motion-ease),
        background var(--app-motion-duration) var(--app-motion-ease);
    }

    .app-dialog__drop i {
      color: var(--heraBlueColor);
      font-size: var(--cj-text-2xl);
      line-height: 1;
    }

    .app-dialog__file-input {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      opacity: 0;
      cursor: pointer;
    }

    .app-dialog__drop:has(.app-dialog__file-input:focus-visible) {
      border-color: var(--heraBlueColor);
      background: var(--appMutedSurfaceColor);
    }

    .app-dialog__drop.is-invalid {
      border-color: var(--dangerColor);
    }

    .app-dialog__prompt {
      margin: 0;
      color: var(--blackColor);
      font-size: var(--cj-text-md);
      font-weight: 500;
    }

    .app-dialog__hint {
      margin: 0;
      color: var(--paragraphColor);
      font-size: var(--cj-text-sm);
    }

    .app-dialog__chosen {
      display: flex;
      align-items: center;
      gap: 10px;
      margin: 12px 0 0;
      font-size: var(--cj-text-sm);
    }

    .app-dialog__chosen-name {
      overflow: hidden;
      color: var(--blackColor);
      font-weight: 500;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .app-dialog__chosen-size {
      color: var(--paragraphColor);
    }

    .app-dialog__remove {
      margin-inline-start: auto;
      padding: 0;
      color: var(--dangerColor);
      background: none;
      border: none;
      font: inherit;
      font-weight: 500;
      cursor: pointer;
    }

    .app-dialog__options {
      display: flex;
      align-items: center;
      gap: 20px;
      flex-wrap: wrap;
    }

    .app-dialog__chunk {
      flex: 0 1 180px;
    }

    .app-dialog__chunk mat-form-field {
      width: 100%;
    }

    .app-dialog__status {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
      padding: 12px 15px;
      border: 1px solid var(--appBorderColor);
      border-radius: 8px;
      color: var(--paragraphColor);
      font-size: var(--cj-text-md);
    }

    .app-dialog__status i {
      color: var(--heraBlueColor);
    }

    .app-dialog__preview {
      display: grid;
      gap: 8px;
      padding: 15px 20px;
      border: 1px solid var(--appBorderColor);
      border-radius: 12px;
    }

    .app-dialog__preview h3 {
      margin: 0;
      color: var(--blackColor);
      font-size: 0.9375rem;
      font-weight: 500;
    }

    .app-dialog__preview-list {
      display: grid;
      gap: 4px;
      margin: 0;
    }

    .app-dialog__preview-row {
      display: flex;
      justify-content: space-between;
      gap: 20px;
    }

    .app-dialog__preview-row dt {
      color: var(--paragraphColor);
    }

    .app-dialog__preview-row dd {
      margin: 0;
      color: var(--blackColor);
      font-weight: 500;
    }

    .app-dialog__dispatched {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 0;
      padding: 12px 15px;
      border: 1px solid var(--appControlBorderColor);
      border-radius: 8px;
      color: var(--heraBlueColor);
      background: var(--appMutedSurfaceColor);
      font-size: var(--cj-text-md);
    }

    .app-dialog__spinner {
      width: 14px;
      height: 14px;
      flex: 0 0 auto;
      border: 2px solid var(--appBorderColor);
      border-top-color: var(--heraBlueColor);
      border-radius: 50%;
      animation: app-dialog-spin 0.8s linear infinite;
    }

    :host-context(body.dark-theme) {
      .app-dialog__template {
        border-color: var(--appBorderColor);
      }

      .app-dialog__prompt,
      .app-dialog__chosen-name,
      .app-dialog__preview h3,
      .app-dialog__preview-row dd {
        color: var(--appHeadingColor);
      }

      .app-dialog__drop {
        border-color: var(--appControlBorderColor);
      }

      .app-dialog__status,
      .app-dialog__preview {
        border-color: var(--appBorderColor);
      }

      .app-dialog__spinner {
        border-color: var(--appBorderColor);
      }
    }

    @keyframes app-dialog-spin {
      to {
        transform: rotate(360deg);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .app-dialog__spinner {
        animation: none;
        opacity: 0.7;
      }
    }
  `,
})
export class ImportDialogComponent {
  private readonly exportJobService = inject(ExportJobService);
  private readonly templatesApi = inject(ImportTemplatesApiService);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  readonly data = inject<ImportDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<ImportDialogComponent>);
  readonly fileInputId = this.dialogRef.id + '-file';
  private validationSubscription: Subscription | undefined;

  readonly accept = ADMIN_IMPORT_EXTENSIONS.map((extension) => `.${extension}`).join(',');

  readonly file = signal<File | null>(null);
  readonly fileError = signal<string | null>(null);
  readonly chunkSize = signal(String(IMPORT_CHUNK_SIZE_DEFAULT));
  readonly override = signal(true);
  readonly validationState = signal<ExportJobState | null>(null);
  readonly importDispatch = signal<ImportDispatch | null>(null);
  readonly importError = signal<string | null>(null);
  readonly importing = signal(false);
  readonly templateDownloading = signal(false);
  readonly templateError = signal<string | null>(null);

  /**
   * The starter-spreadsheet link is UX, not access control (hard rule 5) — the
   * server re-checks `import-templates.show` on both routes. Hiding it from an
   * admin who cannot call it just avoids offering a guaranteed 403.
   */
  readonly canDownloadTemplate = computed(
    () =>
      !!this.data.templateKey &&
      this.permissions.has(this.session.tenantAdmin()?.role, IMPORT_TEMPLATE_PERMISSIONS.show),
  );

  readonly chunkSizeError = computed(() => {
    const raw = this.chunkSize().trim();
    const value = Number(raw);
    if (!raw || !Number.isInteger(value) || value < 10 || value > 1000) {
      return 'export.import.errors.chunkSize';
    }
    return null;
  });

  readonly canSubmit = computed(() => !!this.file() && !this.fileError() && !this.chunkSizeError());

  readonly validationBusy = computed(() => {
    const phase = this.validationState()?.phase;
    return phase === 'starting' || phase === 'polling';
  });

  /**
   * The preview payload is the job's `stats_snapshot`, whose keys are not pinned by
   * any backend Resource (plan.md OPEN-3). Every key that arrives is rendered as a
   * labelled row — never assumed, never dropped.
   */
  readonly previewRows = computed(() => {
    const preview = this.validationState()?.response?.preview;
    if (!preview) {
      return [];
    }

    return Object.entries(preview).map(([key, value]) => ({
      key,
      label: prettifyKey(key),
      value: formatPreviewValue(value),
    }));
  });

  constructor() {
    this.destroyRef.onDestroy(() => this.validationSubscription?.unsubscribe());
  }

  onFileChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.selectFile(input.files?.[0] ?? null);
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.selectFile(event.dataTransfer?.files?.[0] ?? null);
  }

  removeFile(): void {
    this.selectFile(null);
  }

  onChunkSizeInput(event: Event): void {
    this.chunkSize.set((event.target as HTMLInputElement).value);
  }

  onOverrideChange(event: MatCheckboxChange): void {
    this.override.set(event.checked);
  }

  /** Dry-run validation: start the preview job and poll `import/validate/{job}/status`. */
  validateFile(): void {
    const payload = this.payload();
    if (!payload) {
      return;
    }

    this.importDispatch.set(null);
    this.importError.set(null);
    this.runValidation(
      this.exportJobService.startAndPoll(
        () => this.data.api.startImportValidation(payload),
        (jobId) => this.data.api.importValidationStatus(jobId),
        { destroyRef: this.destroyRef, register: this.registration() },
      ),
    );
  }

  recheckValidation(): void {
    const jobId = this.validationState()?.jobId;
    if (!jobId) {
      this.validateFile();
      return;
    }

    this.runValidation(
      this.exportJobService.pollStatus(jobId, (id) => this.data.api.importValidationStatus(id), {
        destroyRef: this.destroyRef,
        register: this.registration(),
      }),
    );
  }

  /**
   * Job Center registration for the validation job.
   *
   * When a caller has not named itself, the resource is derived from the first
   * segment of `titleKey` (`tenants.import.title` → `tenants`) — every existing
   * caller already passes one, so no call site had to change to get a correct
   * label. `admins` is the same default the dialog's own copy uses.
   */
  private registration(): { resourceKey: string; kind: 'import' } {
    const derived = this.data.titleKey?.split('.')[0];
    return { resourceKey: this.data.resourceKey ?? derived ?? 'admins', kind: 'import' };
  }

  /**
   * The real import is fire-and-forget: `POST /admins/import` returns a job id, but there
   * is **no import status route** — the route list exposes `import/validate/{job}/status`
   * only. Polling would spin against a 404 forever, so dispatch is confirmed here and the
   * operator is told the import continues in the background.
   */
  importFile(): void {
    const payload = this.payload();
    if (!payload || this.importing()) {
      return;
    }

    this.importing.set(true);
    this.importError.set(null);
    this.data.api
      .startImport(payload)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (dispatch) => {
          this.importing.set(false);
          if (dispatch) {
            this.importDispatch.set(dispatch);
          } else {
            this.importError.set('errors.generic');
          }
        },
        error: (error: ApiError) => {
          this.importing.set(false);
          this.importError.set(error.message || 'errors.generic');
        },
      });
  }

  /**
   * Fetches the starter spreadsheet through `ApiClient` so the bearer token is
   * attached, then saves the blob. A 404 here is a real deployment condition —
   * `ImportTemplateController::download` returns one when the `.xlsx` is absent
   * from `public/import-templates/` — so it gets its own message rather than the
   * generic failure copy.
   */
  downloadTemplate(): void {
    const key = this.data.templateKey;
    if (!key || this.templateDownloading()) {
      return;
    }

    this.templateDownloading.set(true);
    this.templateError.set(null);
    this.templatesApi
      .download(key)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (blob) => {
          this.templateDownloading.set(false);
          this.saveBlob(blob, `import-${key}.xlsx`);
        },
        error: (error: ApiError) => {
          this.templateDownloading.set(false);
          this.templateError.set(
            error.statusCode === 404
              ? 'export.import.template.missing'
              : error.message || 'errors.generic',
          );
        },
      });
  }

  private saveBlob(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const anchor = this.document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    // The download is bound to the URL at click time; revoking now keeps the
    // workbook from being pinned in memory for the page's lifetime.
    URL.revokeObjectURL(url);
  }

  statusLabel(state: ExportJobState): string {
    return `export.status.${state.status ?? 'QUEUED'}`;
  }

  /** The server's own localized message; only a 429 is replaced with a cooldown hint. */
  failureMessage(state: ExportJobState): string {
    if (state.error?.statusCode === 429) {
      return 'export.cooldown.message';
    }
    return state.message ?? 'errors.generic';
  }

  readableSize(bytes: number): string {
    const kb = bytes / 1024;
    return kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${Math.round(kb)} KB`;
  }

  close(): void {
    this.dialogRef.close();
  }

  private selectFile(file: File | null): void {
    this.file.set(file);
    // A new file invalidates any previous job result.
    this.validationState.set(null);
    this.importDispatch.set(null);
    this.importError.set(null);
    this.validationSubscription?.unsubscribe();

    if (!file) {
      this.fileError.set(null);
      return;
    }

    // Client-side checks run before any network call: a wrong extension or an
    // oversized file is rejected here, matching what the backend would 422 on.
    const failure = (this.data.fileValidator ?? validateAdminImportFile)(file);
    this.fileError.set(failure ? fileErrorKey(failure) : null);
  }

  private payload(): ImportDialogPayload | null {
    const file = this.file();
    if (!file || this.fileError() || this.chunkSizeError()) {
      return null;
    }

    return {
      file,
      chunk_size: Number(this.chunkSize().trim()),
      override: this.override() ? 1 : 0,
    };
  }

  private runValidation(states: Observable<ExportJobState>): void {
    this.validationSubscription?.unsubscribe();
    this.validationSubscription = states
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((state) => this.validationState.set(state));
  }
}

function fileErrorKey(failure: ImportFileValidationFailure): string {
  return failure === 'tooLarge'
    ? 'export.import.errors.tooLarge'
    : 'export.import.errors.invalidExtension';
}

/** Purely cosmetic: underscores/hyphens to spaces. Never interprets the key's meaning. */
function prettifyKey(key: string): string {
  return key.replace(/[_-]+/g, ' ').trim() || key;
}

/** Defensive rendering: objects and arrays are stringified, primitives stringified directly. */
function formatPreviewValue(value: unknown): string {
  if (value === null || value === undefined) {
    return '—';
  }
  if (typeof value === 'object') {
    return JSON.stringify(value);
  }
  return String(value);
}
