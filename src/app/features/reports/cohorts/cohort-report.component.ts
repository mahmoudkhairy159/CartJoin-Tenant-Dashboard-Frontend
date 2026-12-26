import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  DOCUMENT,
  computed,
  inject,
  signal,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { Subscription, finalize } from 'rxjs';
import { ReportJobTracker } from '../report-job-tracker';
import { I18nService } from '@core/i18n/i18n.service';
import { PermissionKey } from '@core/authorization/permission-keys';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { CohortApiService } from './cohort-api.service';
import {
  COVERAGE_FIELDS,
  CohortQuery,
  CohortSnapshot,
  defaultMonths,
  monthQuery,
} from './cohort.model';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';

@Component({
  selector: 'app-customer-cohorts',
  standalone: true,
  imports: [
    LoadingBlockComponent,
    DatePipe,
    FormsModule,
    TranslatePipe,
    HasPermissionDirective,
    EntityCardComponent,
    ActionButtonComponent,
  ],
  templateUrl: './cohort-report.component.html',
  styleUrl: './cohort-report.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortReportComponent {
  readonly language = inject(I18nService).language;
  private readonly api = inject(CohortApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  readonly audience = this.api.audience;
  readonly generatePermission: PermissionKey = 'reports.generate';
  readonly exportPermission: PermissionKey = 'reports.export';
  readonly coverageFields =
    this.audience === 'vendor'
      ? COVERAGE_FIELDS.filter(
          (key) => key !== 'unknown_registration' && key !== 'unknown_relationships',
        )
      : COVERAGE_FIELDS;
  readonly offsets = Array.from({ length: 12 }, (_, index) => index + 1);
  private readonly defaults = defaultMonths();
  readonly fromMonth = signal(this.defaults.from);
  readonly toMonth = signal(this.defaults.to);
  readonly maxMonth = this.defaults.to;
  readonly applied = signal<CohortQuery | null>(monthQuery(this.defaults.from, this.defaults.to));
  readonly snapshot = signal<CohortSnapshot | null>(null);
  readonly loading = signal(false);
  readonly error = signal(false);
  readonly rangeError = signal(false);
  private readonly generationTracker = new ReportJobTracker((id) => this.api.generationStatus(id));
  private readonly exportTracker = new ReportJobTracker((id) => this.api.exportStatus(id));
  readonly generation = this.generationTracker.job;
  readonly exportJob = this.exportTracker.job;
  readonly generationWaiting = this.generationTracker.waiting;
  readonly exportWaiting = this.exportTracker.waiting;
  readonly generationError = this.generationTracker.error;
  readonly exportError = this.exportTracker.error;
  readonly commandBusy = signal(false);
  readonly downloading = signal(false);
  readonly dirty = computed(() => {
    const draft = monthQuery(this.fromMonth(), this.toMonth()),
      applied = this.applied();
    return !draft || !applied || draft.from !== applied.from || draft.to !== applied.to;
  });
  readonly generating = this.generationTracker.active;
  readonly exporting = this.exportTracker.active;
  private version = 0;
  private readRequest?: Subscription;
  private commandRequest?: Subscription;
  private downloadRequest?: Subscription;
  constructor() {
    this.load();
    this.destroyRef.onDestroy(() => this.cancel());
  }
  private cancel() {
    this.readRequest?.unsubscribe();
    this.commandRequest?.unsubscribe();
    this.generationTracker.cancel();
    this.exportTracker.cancel();
    this.downloadRequest?.unsubscribe();
  }
  private reset() {
    ++this.version;
    this.cancel();
    this.snapshot.set(null);
    this.generationTracker.reset();
    this.exportTracker.reset();
    this.commandBusy.set(false);
    this.downloading.set(false);
  }
  apply() {
    const query = monthQuery(this.fromMonth(), this.toMonth());
    this.reset();
    this.applied.set(query && this.toMonth() <= this.maxMonth ? query : null);
    this.rangeError.set(!this.applied());
    if (this.applied()) this.read(this.version);
    else {
      this.loading.set(false);
      this.error.set(false);
    }
  }
  load() {
    if (this.dirty()) return;
    this.reset();
    this.rangeError.set(false);
    if (this.applied()) this.read(this.version);
  }
  private read(version: number) {
    const query = this.applied();
    if (!query) return;
    this.readRequest?.unsubscribe();
    this.loading.set(true);
    this.error.set(false);
    this.readRequest = this.api
      .read(query)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (snapshot) => {
          if (version !== this.version) return;
          this.snapshot.set(snapshot);
          this.loading.set(false);
          this.generationTracker.restore(snapshot.generation, () => this.read(version));
        },
        error: () => {
          if (version !== this.version) return;
          this.loading.set(false);
          this.error.set(true);
        },
      });
  }
  requestGeneration() {
    const query = this.applied();
    if (!query || this.loading() || this.dirty() || this.commandBusy() || this.generating()) return;
    const version = this.version;
    this.commandBusy.set(true);
    this.generationError.set(false);
    this.commandRequest = this.api
      .generate(query)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.commandBusy.set(false)),
      )
      .subscribe({
        next: (job) => {
          if (version !== this.version) return;
          this.generationTracker.watch(job, () => this.read(version));
        },
        error: () => {
          if (version === this.version) this.generationError.set(true);
        },
      });
  }
  requestExport() {
    const query = this.applied();
    if (
      !query ||
      this.dirty() ||
      !this.snapshot()?.available ||
      this.commandBusy() ||
      this.exporting()
    )
      return;
    const version = this.version;
    this.commandBusy.set(true);
    this.exportTracker.reset();
    this.commandRequest = this.api
      .export(query)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.commandBusy.set(false)),
      )
      .subscribe({
        next: (job) => {
          if (version !== this.version) return;
          this.exportTracker.watch(job);
        },
        error: () => {
          if (version === this.version) this.exportError.set(true);
        },
      });
  }
  recheckExport() {
    const job = this.exportJob();
    if (job) this.exportTracker.watch(job);
  }
  download() {
    const job = this.exportJob(),
      query = this.applied();
    if (!job || job.status !== 'ready' || !query || this.dirty() || this.downloading()) return;
    const version = this.version;
    this.downloading.set(true);
    this.exportError.set(false);
    this.downloadRequest = this.api
      .download(job.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.downloading.set(false)),
      )
      .subscribe({
        next: (blob) => {
          if (version !== this.version) return;
          const url = URL.createObjectURL(blob),
            link = this.document.createElement('a');
          link.href = url;
          link.download = `customer-cohorts-${query.from}-${query.to}.json`;
          link.click();
          URL.revokeObjectURL(url);
        },
        error: () => {
          if (version === this.version) this.exportError.set(true);
        },
      });
  }
}
