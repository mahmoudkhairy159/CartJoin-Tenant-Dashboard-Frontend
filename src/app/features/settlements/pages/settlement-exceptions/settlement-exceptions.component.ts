import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, of, Subject, switchMap } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
  DataTablePageEvent,
} from '@shared/components/data-table/data-table.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { numericRouteId } from '@shared/utils/route-params';
import { SETTLEMENT_EXCEPTION_PERMISSIONS } from '../../settlements.permissions';

type ExceptionStatus = 'open' | 'acknowledged' | 'resolved';
type ReviewAction = 'acknowledge' | 'recheck' | 'approve_subsidy';

interface ExceptionReview {
  id: number;
  actor_id: number;
  action: ReviewAction;
  resulting_status: ExceptionStatus;
  note: string;
  created_at: string;
}

interface SettlementException {
  id: number;
  vendor_id: number;
  currency_id: number;
  reason: string;
  reason_label: string;
  status: ExceptionStatus;
  status_label: string;
  order_id: number | null;
  order_item_id: number | null;
  source_id: number | null;
  period_start: string | null;
  period_end: string | null;
  first_detected_at: string;
  last_detected_at: string;
  review_history?: ExceptionReview[];
}

@Component({
  selector: 'app-settlement-exceptions',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    LoadingBlockComponent,
    ActionButtonComponent,
    AlertComponent,
    DataTableCellDirective,
    DataTableComponent,
    EntityCardComponent,
    EntityLinkComponent,
    HasPermissionDirective,
    LocalDateTimePipe,
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
  ],
  templateUrl: './settlement-exceptions.component.html',
})
export class SettlementExceptionsComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly api = inject(ApiClient);
  private readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly readRequests = new Subject<void>();
  private readonly submit = createAsyncFormSubmit();
  private readonly id = signal<number | null>(null);
  private query: DataTablePageEvent = { page: 1, per_page: 15 };

  readonly path = '/settlement-exceptions';
  readonly permissions = SETTLEMENT_EXCEPTION_PERMISSIONS;
  readonly statuses: readonly ExceptionStatus[] = ['open', 'acknowledged', 'resolved'];
  readonly statusFilter = signal('');
  readonly state = signal<'loading' | 'ready' | 'error'>('loading');
  readonly list = signal<Paginated<SettlementException> | null>(null);
  readonly detail = signal<SettlementException | null>(null);
  readonly showDetail = this.id.asReadonly();
  readonly busy = this.submit.busy;
  readonly formError = this.submit.formError;

  readonly columns = translatedComputed<readonly DataTableColumn<SettlementException>[]>(() =>
    [
      'id',
      'reason_label',
      'status_label',
      'order_id',
      'vendor_id',
      'currency_id',
      'last_detected_at',
    ].map((key) => ({
      key,
      header: this.i18n.instant('settlements.exceptions.columns.' + key),
    })),
  );
  readonly form = inject(NonNullableFormBuilder).group({
    note: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(1000)]],
  });

  constructor() {
    this.readRequests
      .pipe(
        switchMap(() => {
          const id = this.id();
          this.state.set('loading');
          return this.api
            .get<Paginated<SettlementException> | SettlementException>(
              id === null ? 'settlement-exceptions' : 'settlement-exceptions/' + id,
              {
                params:
                  id === null
                    ? toQueryParams({ ...this.query, status: this.statusFilter() || undefined })
                    : undefined,
              },
            )
            .pipe(catchError(() => of(undefined)));
        }),
        takeUntilDestroyed(),
      )
      .subscribe((result) => {
        if (!result) {
          this.state.set('error');
          return;
        }

        if ('items' in result) this.list.set(result);
        else this.detail.set(result);
        this.state.set('ready');
      });

    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      this.id.set(numericRouteId(params.get('id')));
      this.detail.set(null);
      this.form.reset();
      this.submit.setFormError(null);
      this.load();
    });
  }

  load(query: DataTablePageEvent = this.query): void {
    this.query = query;
    this.readRequests.next();
  }

  filter(status: string): void {
    this.statusFilter.set(status);
    this.load({ ...this.query, page: 1 });
  }

  review(action: ReviewAction): void {
    const id = this.id();
    if (!id || !this.submit.begin(this.form)) return;
    const options = formWriteOptions();

    this.api
      .post<SettlementException>(
        'settlement-exceptions/' + id + '/review',
        { action, note: this.form.controls.note.value.trim() },
        options,
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.submit.finish();
          if (this.id() !== id) return;
          if (result) {
            this.detail.set(result);
            this.form.reset();
          } else {
            this.load();
          }
        },
        error: (error: ApiError) => {
          if (this.id() === id) {
            this.submit.fail(error, { form: this.form, defaultMessage: 'errors.generic' });
          } else {
            this.submit.finish();
          }
        },
      });
  }
}
