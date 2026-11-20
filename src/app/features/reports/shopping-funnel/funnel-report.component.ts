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
import { FunnelApiService } from './funnel-api.service';
import {
  COVERAGE_FIELDS,
  FunnelJob,
  FunnelQuery,
  FunnelSnapshot,
  defaultDays,
  lastClosedDay,
  dayQuery,
} from './funnel.model';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';

@Component({
  selector: 'app-shopping-funnel',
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
  templateUrl: './funnel-report.component.html',
  styleUrl: './funnel-report.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FunnelReportComponent {
  readonly language = inject(I18nService).language;
  private readonly api = inject(FunnelApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  readonly audience = this.api.audience;
  readonly generatePermission: PermissionKey = 'reports.generate';
  readonly exportPermission: PermissionKey = 'reports.export';
  readonly coverageFields = COVERAGE_FIELDS;
  readonly populationFields = ['admitted', 'observed', 'mature', 'provisional'] as const;
  private readonly defaults = defaultDays();
  readonly fromDay = signal(this.defaults.from);
  readonly toDay = signal(this.defaults.to);
  readonly maxDay = lastClosedDay();
  readonly applied = signal<FunnelQuery | null>(dayQuery(this.defaults.from, this.defaults.to));
  readonly snapshot = signal<FunnelSnapshot | null>(null);
  readonly loading = signal(false);
  readonly error = signal(false);
  readonly rangeError = signal(false);
  readonly generation = signal<FunnelJob | null>(null);
  readonly exportJob = signal<FunnelJob | null>(null);
  readonly generationWaiting = signal(false);
  readonly exportWaiting = signal(false);
  readonly generationError = signal(false);
  readonly exportError = signal(false);
  readonly commandBusy = signal(false);
  readonly downloading = signal(false);
  readonly dirty = computed(() => {
    const draft = dayQuery(this.fromDay(), this.toDay()),
      applied = this.applied();
    return !draft || !applied || draft.from !== applied.from || draft.to !== applied.to;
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
  private reset(keepSnapshot = false) {
    ++this.version;
    this.cancel();
    if (!keepSnapshot) this.snapshot.set(null);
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
    const query = dayQuery(this.fromDay(), this.toDay());
    this.reset();
    this.applied.set(query && this.toDay() <= this.maxDay ? query : null);
    this.rangeError.set(!this.applied());
    if (this.applied()) this.read(this.version);
    else {
      this.loading.set(false);
      this.error.set(false);
    }
  }
  load() {
    if (this.dirty()) return;
    this.reset(true);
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
      this.loading() ||
      this.error() ||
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
  private watch(job: FunnelJob, kind: 'generation' | 'export', version: number) {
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
          link.download = `shopping-funnel-${query.from}-${query.to}.json`;
          link.click();
          URL.revokeObjectURL(url);
        },
        error: () => {
          if (version === this.version) this.exportError.set(true);
        },
      });
  }
}
