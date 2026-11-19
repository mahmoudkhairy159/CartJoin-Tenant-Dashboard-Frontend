import {
  ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, output,
  signal, untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, Subscription, exhaustMap, finalize, takeWhile, timer } from 'rxjs';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { downloadBlob } from '@shared/utils/download-blob';
import {
  PriceListCsvExport, PriceListCsvImport, PriceListVersion,
} from '../../models/price-list-versions.model';
import { PriceListVersionsApiService } from '../../services/price-list-versions-api.service';

const POLL_MS = 2500;
const MAX_CSV_BYTES = 2 * 1024 * 1024;

function pending(status: string): boolean {
  return status === 'queued' || status === 'processing';
}

@Component({
  selector: 'app-price-list-draft-csv',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, ActionButtonComponent, AlertComponent, EntityCardComponent],
  templateUrl: './price-list-draft-csv.component.html',
})
export class PriceListDraftCsvComponent {
  private readonly api = inject(PriceListVersionsApiService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private currentDraftId: number | null = null;
  private importPolling?: Subscription;
  private exportPolling?: Subscription;

  readonly draft = input.required<PriceListVersion>();
  readonly importAllowed = input(false);
  readonly blocked = input(false);
  readonly revisionChanged = output<number>();
  readonly file = signal<File | null>(null);
  readonly importJob = signal<PriceListCsvImport | null>(null);
  readonly exportJob = signal<PriceListCsvExport | null>(null);
  readonly importError = signal<string | null>(null);
  readonly exportError = signal<string | null>(null);
  readonly validating = signal(false);
  readonly applying = signal(false);
  readonly exporting = signal(false);
  readonly downloading = signal(false);
  readonly pending = pending;
  readonly importStale = computed(() => {
    const job = this.importJob();
    const draft = this.draft();
    return !!job && job.status === 'ready' &&
      (job.draft_id !== draft.id || job.draft_revision !== draft.revision);
  });
  readonly canApply = computed(() =>
    this.importAllowed() && !this.blocked() && !this.applying() && !this.importStale() &&
      this.importJob()?.status === 'ready',
  );

  constructor() {
    effect(() => {
      const draftId = this.draft().id;
      untracked(() => {
        if (this.currentDraftId === draftId) return;
        this.currentDraftId = draftId;
        this.importPolling?.unsubscribe();
        this.exportPolling?.unsubscribe();
        this.importJob.set(null);
        this.exportJob.set(null);
        this.file.set(null);
        this.importError.set(null);
        this.exportError.set(null);
      });
    });
  }

  selectFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    this.importError.set(null);
    if (file && (!/\.csv$/i.test(file.name) || file.size > MAX_CSV_BYTES || file.size === 0)) {
      this.importError.set('priceLists.versions.csv.invalidFile');
      this.file.set(null);
      input.value = '';
      return;
    }
    this.file.set(file);
  }

  startImport(): void {
    const file = this.file();
    const draft = this.draft();
    if (!file || !this.importAllowed() || this.blocked() || this.validating() || this.applying()) return;
    this.importPolling?.unsubscribe();
    this.importJob.set(null);
    this.importError.set(null);
    this.validating.set(true);
    this.api.startImport(draft.price_list_id, file, draft.revision)
      .pipe(finalize(() => this.validating.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (job) => {
          if (this.draft().id !== draft.id) return;
          if (!job) {
            this.importError.set('errors.generic');
            return;
          }
          this.importJob.set(job);
          if (pending(job.status)) this.pollImport();
        },
        error: (error: ApiError) => this.importError.set(this.errorMessage(error)),
      });
  }

  applyImport(): void {
    const job = this.importJob();
    const draft = this.draft();
    if (!job || !this.canApply()) return;
    this.importError.set(null);
    this.applying.set(true);
    this.api.applyImport(draft.price_list_id, job.id, draft.revision)
      .pipe(finalize(() => this.applying.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          if (this.draft().id !== draft.id) return;
          if (
            result?.status !== 'applied' || result.applied_revision === null ||
            result.applied_revision <= draft.revision
          ) {
            this.importError.set('priceLists.versions.conflict');
            return;
          }
          this.importJob.set(result);
          this.revisionChanged.emit(result.applied_revision);
          this.toast.success('priceLists.versions.csv.appliedToast');
        },
        error: (error: ApiError) => this.importError.set(this.errorMessage(error)),
      });
  }

  startExport(): void {
    const draft = this.draft();
    if (this.blocked() || this.exporting()) return;
    this.exportPolling?.unsubscribe();
    this.exportJob.set(null);
    this.exportError.set(null);
    this.exporting.set(true);
    this.api.startExport(draft.price_list_id, draft.revision)
      .pipe(finalize(() => this.exporting.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (job) => {
          if (this.draft().id !== draft.id) return;
          if (!job) {
            this.exportError.set('errors.generic');
            return;
          }
          this.exportJob.set(job);
          if (pending(job.status)) this.pollExport();
        },
        error: (error: ApiError) => this.exportError.set(this.errorMessage(error)),
      });
  }

  download(): void {
    const job = this.exportJob();
    const draft = this.draft();
    if (!job || job.status !== 'ready' || this.downloading()) return;
    this.exportError.set(null);
    this.downloading.set(true);
    this.api.exportFile(draft.price_list_id, job.id)
      .pipe(finalize(() => this.downloading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (blob) => downloadBlob(
          blob, `price-list-${draft.price_list_id}-draft-${job.draft_id}-revision-${job.draft_revision}.csv`,
        ),
        error: (error: ApiError) => this.exportError.set(this.errorMessage(error)),
      });
  }

  pollImport(): void {
    const job = this.importJob();
    if (!job || !pending(job.status)) return;
    const listId = this.draft().price_list_id;
    this.importPolling?.unsubscribe();
    this.importError.set(null);
    this.importPolling = this.poll(
      () => this.api.importStatus(listId, job.id),
      (result) => this.importJob.set(result),
      (message) => this.importError.set(message),
    );
  }

  pollExport(): void {
    const job = this.exportJob();
    if (!job || !pending(job.status)) return;
    const listId = this.draft().price_list_id;
    this.exportPolling?.unsubscribe();
    this.exportError.set(null);
    this.exportPolling = this.poll(
      () => this.api.exportStatus(listId, job.id),
      (result) => this.exportJob.set(result),
      (message) => this.exportError.set(message),
    );
  }

  private poll<Job extends { status: string }>(
    read: () => Observable<Job | undefined>,
    update: (job: Job) => void,
    fail: (message: string) => void,
  ): Subscription {
    return timer(0, POLL_MS).pipe(
      exhaustMap(read),
      takeWhile((job) => !!job && pending(job.status), true),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (job) => {
        if (job) update(job);
        else fail('errors.generic');
      },
      error: (error: ApiError) => fail(this.errorMessage(error)),
    });
  }

  private errorMessage(error: ApiError): string {
    return error.statusCode === 409
      ? 'priceLists.versions.conflict'
      : (Object.values(error.errors ?? {}).find((messages) => messages.length)?.[0] ||
          error.message || 'errors.generic');
  }
}
