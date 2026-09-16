import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { AuditLog, auditLogChanges, auditLogExtraProperties } from '@domain/models/audit-log.model';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import {
  DetailTabContentDirective,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { JsonViewerComponent } from '@shared/components/json-viewer/json-viewer.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { PageStatus } from '@shared/utils/page-status';
import { AuditLogsApiService } from '../../services/audit-logs-api.service';
import {
  auditActorLabel,
  auditEventLabel,
  auditEventVariant,
  auditSubjectLabel,
} from '../audit-log-views';

/**
 * One audit record.
 *
 * The substance is in `properties`, which Spatie fills with `attributes` (what
 * the row became) and `old` (what it was). They are shown as two viewers side
 * by side rather than as a computed diff: the bag is untyped, values can be
 * nested, and a rendered "diff" of arbitrary JSON would be a guess. Anything
 * else in the bag is shown too, because a custom log's whole content can live
 * there.
 *
 * The id is passed through as a string: the controller's signature is
 * `int|string`, so nothing here assumes a number.
 */
@Component({
  selector: 'app-audit-log-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    MatButtonModule,
    DetailHeaderComponent,
    DetailPageComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    InfoCardComponent,
    JsonViewerComponent,
    StatusChipComponent,
  ],
  templateUrl: './audit-log-detail.component.html',
  styleUrl: './audit-log-detail.component.scss',
})
export class AuditLogDetailComponent {
  private readonly api = inject(AuditLogsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly destroyRef = inject(DestroyRef);

  readonly status = signal<PageStatus>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<AuditLog | null>(null);
  private readonly recordId = signal<string | null>(null);

  readonly dash = translatedComputed(() => this.i18n.instant('auditLogs.emptyValue'));
  readonly eventVariant = auditEventVariant;

  readonly tabs = [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
  ];

  readonly eventLabel = computed(() => auditEventLabel(this.record()?.event, this.i18n));

  readonly changes = computed(() => {
    const log = this.record();
    return log ? auditLogChanges(log) : { attributes: null, old: null };
  });

  readonly extraProperties = computed(() => {
    const log = this.record();
    return log ? auditLogExtraProperties(log) : null;
  });

  readonly detailRows = computed(() => {
    const log = this.record();
    if (!log) {
      return [];
    }

    return [
      {
        label: this.i18n.instant('auditLogs.columns.when'),
        value: formatBackendUtcDateTime(log.created_at, this.locale, 'medium', this.dash()),
      },
      {
        label: this.i18n.instant('auditLogs.columns.subject'),
        value: auditSubjectLabel(log, this.i18n),
      },
      {
        label: this.i18n.instant('auditLogs.columns.causer'),
        value: auditActorLabel(log.causer_type, log.causer_id, this.i18n),
      },
      {
        label: this.i18n.instant('auditLogs.fields.logName'),
        value: log.log_name ?? this.dash(),
      },
      {
        // Groups every row written by the same transaction.
        label: this.i18n.instant('auditLogs.fields.batch'),
        value: log.batch_uuid ?? this.dash(),
      },
    ];
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.recordId.set(params.get('id'));
      this.reload();
    });
  }

  backToList(): void {
    void this.router.navigate(['/audit-logs']);
  }

  reload(): void {
    const id = this.recordId();
    if (!id) {
      this.status.set('not-found');
      return;
    }

    this.status.set('loading');
    this.api
      .showRecord(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (log) => {
          if (!log) {
            this.status.set('not-found');
            return;
          }
          this.record.set(log);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            return;
          }
          this.errorMessage.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }
}
