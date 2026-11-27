import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';

import { ApiError } from '@core/models/api-error.model';
import {
  SEO_TEST_PATH_MAX_LENGTH,
  SeoRedirectDiagnostics,
  SeoRedirectImportResult,
  SeoRedirectMatch,
} from '@domain/models/seo.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { downloadBlob } from '@shared/utils/download-blob';
import { SeoApiService } from '../../services/seo-api.service';

const MAX_CSV_BYTES = 2 * 1024 * 1024;

@Component({
  selector: 'app-seo-redirect-tools',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    ActionButtonComponent,
    AlertComponent,
    EntityCardComponent,
    LoadingBlockComponent,
    LocalDateTimePipe,
  ],
  templateUrl: './seo-redirect-tools.component.html',
  styleUrl: './seo-redirect-tools.component.scss',
})
export class SeoRedirectToolsComponent {
  private readonly api = inject(SeoApiService);
  private readonly destroyRef = inject(DestroyRef);

  readonly changed = output<void>();
  readonly pathMaxLength = SEO_TEST_PATH_MAX_LENGTH;
  readonly path = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.maxLength(SEO_TEST_PATH_MAX_LENGTH)],
  });
  readonly testing = signal(false);
  readonly testError = signal<string | null>(null);
  readonly tested = signal<{ path: string; result: SeoRedirectMatch | null } | null>(null);

  readonly file = signal<File | null>(null);
  readonly importing = signal(false);
  readonly exporting = signal(false);
  readonly csvError = signal<string | null>(null);
  readonly preview = signal<SeoRedirectImportResult | null>(null);
  readonly imported = signal<number | null>(null);
  readonly conflicts = computed(() => this.preview()?.rows.filter((row) => row.error) ?? []);
  readonly canImport = computed(
    () => !!this.file() && !!this.preview()?.rows.length && this.conflicts().length === 0,
  );
  readonly diagnostics = signal<SeoRedirectDiagnostics | null>(null);
  readonly loadingDiagnostics = signal(false);
  readonly diagnosticsError = signal<string | null>(null);

  test(event: Event): void {
    event.preventDefault();
    const path = this.path.value.trim();
    if (!path || this.path.invalid || this.testing()) return;

    this.testError.set(null);
    this.tested.set(null);
    this.testing.set(true);
    this.api
      .testRedirect(path, formWriteOptions())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.testing.set(false);
          this.tested.set({ path, result: result ?? null });
        },
        error: (error: ApiError) => {
          this.testing.set(false);
          if (error.statusCode === 404) {
            this.tested.set({ path, result: null });
          } else {
            this.testError.set(error.message || 'errors.generic');
          }
        },
      });
  }

  selectFile(input: HTMLInputElement): void {
    const file = input.files?.item(0) ?? null;
    input.value = '';
    this.file.set(null);
    this.preview.set(null);
    this.imported.set(null);
    this.csvError.set(null);
    if (!file) return;
    if (!/\.csv$/iu.test(file.name) || file.size === 0 || file.size > MAX_CSV_BYTES) {
      this.csvError.set('seo.redirects.tools.invalidFile');
      return;
    }
    this.file.set(file);
  }

  processCsv(dryRun: boolean): void {
    const file = this.file();
    if (!file || this.importing() || (!dryRun && !this.canImport())) return;

    this.importing.set(true);
    this.csvError.set(null);
    this.imported.set(null);
    this.preview.set(null);
    this.api
      .importRedirects(file, dryRun, formWriteOptions())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.importing.set(false);
          if (!result) {
            this.csvError.set('errors.generic');
            return;
          }
          this.preview.set(result);
          if (!dryRun && result.imported > 0) {
            this.imported.set(result.imported);
            this.file.set(null);
            this.changed.emit();
          }
        },
        error: (error: ApiError) => {
          this.importing.set(false);
          this.csvError.set(error.message || 'errors.generic');
        },
      });
  }

  exportCsv(): void {
    if (this.exporting()) return;

    this.exporting.set(true);
    this.csvError.set(null);
    this.api
      .exportRedirects()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (file) => {
          this.exporting.set(false);
          downloadBlob(file, 'seo-redirects.csv');
        },
        error: (error: ApiError) => {
          this.exporting.set(false);
          this.csvError.set(error.message || 'errors.generic');
        },
      });
  }

  loadDiagnostics(): void {
    if (this.loadingDiagnostics()) return;

    this.loadingDiagnostics.set(true);
    this.diagnosticsError.set(null);
    this.api
      .redirectDiagnostics()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.loadingDiagnostics.set(false);
          this.diagnostics.set(result ?? null);
        },
        error: (error: ApiError) => {
          this.loadingDiagnostics.set(false);
          this.diagnosticsError.set(error.message || 'errors.generic');
        },
      });
  }
}
