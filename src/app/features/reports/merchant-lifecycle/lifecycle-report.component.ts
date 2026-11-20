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
import { Subscription, exhaustMap, finalize, take, timeout, timer } from 'rxjs';
import { I18nService } from '@core/i18n/i18n.service';
import { PermissionKey } from '@core/authorization/permission-keys';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { LifecycleApiService } from './lifecycle-api.service';
import {
  APPLICATION_FIELDS,
  EPISODE_FIELDS,
  COVERAGE_FIELDS,
  OFFSETS,
  LifecycleJob,
  LifecycleQuery,
  LifecycleSnapshot,
  defaultMonths,
  latestMonth,
  monthQuery,
} from './lifecycle.model';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';

@Component({
  selector: 'app-merchant-lifecycle',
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
  templateUrl: './lifecycle-report.component.html',
  styleUrl: './lifecycle-report.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LifecycleReportComponent {
  readonly language = inject(I18nService).language;
  private readonly api = inject(LifecycleApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  readonly audience = this.api.audience;
  readonly groups = ['businesses', 'workspaces'] as const;
  readonly sectionKeys = [
    'applications',
    'businesses',
    'workspaces',
    'activation',
    'commercial_retention',
    'billing_recovery',
    'coverage',
  ] as const;
  readonly applicationFields = APPLICATION_FIELDS;
  readonly episodeFields = EPISODE_FIELDS;
  readonly coverageFields = COVERAGE_FIELDS;
  readonly offsets = OFFSETS;
  readonly retentionMode = signal<'activity' | 'repeat'>('activity');
  readonly generatePermission: PermissionKey = 'reports.generate';
  readonly exportPermission: PermissionKey = 'reports.export';
  private readonly defaults = defaultMonths();
  readonly fromMonth = signal(this.defaults.from_month);
  readonly toMonth = signal(this.defaults.to_month);
  readonly maxMonth = latestMonth();
  readonly applied = signal<LifecycleQuery | null>(
    monthQuery(this.defaults.from_month, this.defaults.to_month),
  );
  readonly snapshot = signal<LifecycleSnapshot | null>(null);
  readonly loading = signal(false);
  readonly error = signal(false);
  readonly rangeError = signal(false);
  readonly generation = signal<LifecycleJob | null>(null);
  readonly exportJob = signal<LifecycleJob | null>(null);
  readonly generationWaiting = signal(false);
  readonly exportWaiting = signal(false);
  readonly generationError = signal(false);
  readonly exportError = signal(false);
  readonly commandBusy = signal(false);
  readonly downloading = signal(false);
  readonly dirty = computed(() => {
    const draft = monthQuery(this.fromMonth(), this.toMonth()),
      applied = this.applied();
    return (
      !draft ||
      !applied ||
      draft.from_month !== applied.from_month ||
      draft.to_month !== applied.to_month
    );
  });
  readonly generating = computed(
    () => this.generation()?.status === 'queued' || this.generation()?.status === 'processing',
  );
  readonly exporting = computed(
    () => this.exportJob()?.status === 'queued' || this.exportJob()?.status === 'processing',
  );
  private version = 0;
  private readRequest?: Subscription;
  private commandRequest?: Subscription;
  private generationPoll?: Subscription;
  private exportPoll?: Subscription;
  private downloadRequest?: Subscription;
  constructor() {
    this.load();
    this.destroyRef.onDestroy(() => this.cancel());
  }
  private cancel() {
    this.readRequest?.unsubscribe();
    this.commandRequest?.unsubscribe();
    this.generationPoll?.unsubscribe();
    this.exportPoll?.unsubscribe();
    this.downloadRequest?.unsubscribe();
  }
  private reset() {
    ++this.version;
    this.cancel();
    this.snapshot.set(null);
    this.generation.set(null);
    this.exportJob.set(null);
    this.generationWaiting.set(false);
    this.exportWaiting.set(false);
    this.generationError.set(false);
    this.exportError.set(false);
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
          this.generation.set(snapshot.generation);
          if (
            snapshot.generation &&
            (snapshot.generation.status === 'queued' || snapshot.generation.status === 'processing')
          )
            this.watch(snapshot.generation, 'generation', version);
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
    if (!query || this.dirty() || this.commandBusy() || this.generating()) return;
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
          this.generation.set(job);
          this.watch(job, 'generation', version);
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
    this.exportError.set(false);
    this.exportJob.set(null);
    this.commandRequest = this.api
      .export(query)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.commandBusy.set(false)),
      )
      .subscribe({
        next: (job) => {
          if (version !== this.version) return;
          this.exportJob.set(job);
          this.watch(job, 'export', version);
        },
        error: () => {
          if (version === this.version) this.exportError.set(true);
        },
      });
  }
  private watch(job: LifecycleJob, kind: 'generation' | 'export', version: number) {
    if (kind === 'generation') this.generationPoll?.unsubscribe();
    else this.exportPoll?.unsubscribe();
    const waiting = kind === 'generation' ? this.generationWaiting : this.exportWaiting;
    const failed = kind === 'generation' ? this.generationError : this.exportError;
    waiting.set(false);
    failed.set(false);
    if (job.status === 'failed') return;
    if (job.status === 'ready') {
      if (kind === 'generation') this.read(version);
      return;
    }
    let ticks = 0;
    const poll = timer(0, 3000)
      .pipe(
        take(40),
        exhaustMap(() =>
          (kind === 'generation'
            ? this.api.generationStatus(job.id)
            : this.api.exportStatus(job.id)
          ).pipe(timeout(15000)),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (status) => {
          if (version !== this.version) return;
          (kind === 'generation' ? this.generation : this.exportJob).set({ id: job.id, status });
          if (status === 'ready' || status === 'failed') {
            (kind === 'generation' ? this.generationPoll : this.exportPoll)?.unsubscribe();
            if (status === 'ready' && kind === 'generation') this.read(version);
          } else if (++ticks >= 40) {
            waiting.set(true);
            (kind === 'generation' ? this.generationPoll : this.exportPoll)?.unsubscribe();
          }
        },
        error: () => {
          if (version === this.version) failed.set(true);
        },
        complete: () => {
          const state = (kind === 'generation' ? this.generation : this.exportJob)();
          if (
            version === this.version &&
            (state?.status === 'queued' || state?.status === 'processing')
          )
            waiting.set(true);
        },
      });
    if (kind === 'generation') this.generationPoll = poll;
    else this.exportPoll = poll;
  }
  recheckExport() {
    const job = this.exportJob();
    if (job) this.watch(job, 'export', this.version);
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
          link.download = `merchant-lifecycle-${query.from_month}-${query.to_month}.json`;
          link.click();
          URL.revokeObjectURL(url);
        },
        error: () => {
          if (version === this.version) this.exportError.set(true);
        },
      });
  }
}
