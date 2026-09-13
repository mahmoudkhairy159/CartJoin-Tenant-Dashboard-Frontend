import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  LOCALE_ID,
  signal,
} from '@angular/core';
import { MoneyPipe, formatMoney } from '@shared/pipes/money.pipe';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { OrderItemCommission } from '@domain/models/commission.model';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import {
  DetailTabContentDirective,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { JsonViewerComponent } from '@shared/components/json-viewer/json-viewer.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { CurrencyLookup } from '@shared/utils/currency-lookup';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { CommissionsApiService } from '../../services/commissions-api.service';
import {
  commissionStatusLabels,
  commissionStatusVariant,
  resolutionSourceLabels,
} from '../commission-views';

/**
 * One captured commission, and the reasoning behind it.
 *
 * The value of this page is `resolution_trace` and `base_components`: they say
 * **which rule won** and **what the base was built from**, which is the whole
 * answer when a vendor disputes a rate. Both are free JSON with no declared
 * shape, so they are rendered as JSON rather than given a schema this client
 * would be inventing.
 *
 * There is nothing to do here — commissions are captured and reversed by the
 * order pipeline, never edited — so the page carries no actions.
 */
@Component({
  selector: 'app-commission-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MoneyPipe,
    TranslatePipe,
    MatButtonModule,
    DetailHeaderComponent,
    DetailPageComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    EntityLinkComponent,
    InfoCardComponent,
    JsonViewerComponent,
    StatusChipComponent,
  ],
  templateUrl: './commission-detail.component.html',
  styleUrl: './commission-detail.component.scss',
})
export class CommissionDetailComponent {
  private readonly api = inject(CommissionsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly currencyLookup = inject(CurrencyLookup);
  private readonly destroyRef = inject(DestroyRef);

  readonly status = signal<PageStatus>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<OrderItemCommission | null>(null);
  private readonly recordId = signal<number | null>(null);

  readonly statusLabels = translatedComputed(() => commissionStatusLabels(this.i18n));
  readonly sourceLabels = translatedComputed(() => resolutionSourceLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('commissions.emptyValue'));
  readonly statusVariant = commissionStatusVariant;

  readonly overviewTabs = [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
  ];

  readonly amountRows = computed(() => {
    const record = this.record();
    if (!record) {
      return [];
    }

    return [
      {
        label: this.i18n.instant('commissions.columns.gross'),
        value: formatMoney(record.gross_amount, this.locale),
      },
      {
        label: this.i18n.instant('commissions.fields.base'),
        value: formatMoney(record.commission_base_amount, this.locale),
      },
      {
        label: this.i18n.instant('commissions.columns.commission'),
        value: formatMoney(record.commission_amount, this.locale),
      },
      {
        label: this.i18n.instant('commissions.columns.percentage'),
        value:
          record.commission_percentage !== null ? `${record.commission_percentage}%` : this.dash(),
      },
      {
        label: this.i18n.instant('commissions.columns.currency'),
        value: this.currencyLookup.nameFor(record.currency_id) ?? `#${record.currency_id}`,
      },
    ];
  });

  /**
   * `resolution_source` is a key string from `CommissionResolutionSource`, and
   * the generated map may not have it if the backend adds a source — so the
   * raw key is shown rather than an empty cell.
   */
  readonly resolutionLabel = computed(() => {
    const source = this.record()?.resolution_source;
    if (!source) {
      return this.dash();
    }
    return this.sourceLabels()[source] ?? source;
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.recordId.set(numericRouteId(params.get('id')));
      this.reload();
    });
  }

  backToList(): void {
    void this.router.navigate(['/commissions']);
  }

  reload(): void {
    const id = this.recordId();
    if (id === null) {
      this.status.set('not-found');
      return;
    }

    this.status.set('loading');
    this.api
      .showCommission(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (record) => {
          if (!record) {
            this.status.set('not-found');
            return;
          }
          this.record.set(record);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          // 404 covers another tenant's row as well as a missing one.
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
