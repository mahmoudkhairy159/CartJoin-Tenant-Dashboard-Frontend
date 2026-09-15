import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import {
  MatAccordion,
  MatExpansionModule,
} from '@angular/material/expansion';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, of, tap } from 'rxjs';
import { NgTemplateOutlet } from '@angular/common';

import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { Invoice, canCancelInvoice } from '@domain/models/invoice.model';
import { InvoiceSeries, InvoiceSeriesValues } from '@domain/enums/invoice-series';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import {
  DetailTabContentDirective,
  DetailTabDescriptor,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { INVOICE_PERMISSIONS } from '../../invoices.permissions';
import { InvoicesApiService } from '../../services/invoices-api.service';
import { createPdfDownloader } from '../../services/pdf-download';
import { invoiceStatusLabels, invoiceStatusVariant, invoiceTotalRows } from '../invoice-views';

/**
 * One invoice: what was billed, against which orders, and the PDF.
 *
 * **Cancelling is only possible while the invoice is draft or issued.** Once it
 * has been paid or credited it is part of the financial record, and the backend
 * refuses with a 422. The button appears from those two statuses alone.
 *
 * An invoice covers **one or more orders** — a multi-vendor cart is split into
 * an order per vendor but billed once — so the orders are a list.
 */
@Component({
  selector: 'app-invoice-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MoneyPipe,
    NgTemplateOutlet,
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatAccordion,
    MatExpansionModule,
    ActionButtonComponent,
    AlertComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    EntityCardComponent,
    EntityLinkComponent,
    StatusChipComponent,
  ],
  templateUrl: './invoice-detail.component.html',
  styleUrl: './invoice-detail.component.scss',
})
export class InvoiceDetailComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(InvoicesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly pdf = createPdfDownloader();

  readonly permissionsMap = INVOICE_PERMISSIONS;
  readonly pdfBusyId = this.pdf.busyId;

  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly invoice = signal<Invoice | null>(null);
  readonly invoiceId = signal<number | null>(null);
  readonly busy = signal(false);
  readonly actionError = signal<string | null>(null);
  readonly cancelling = signal(false);

  readonly statusLabels = translatedComputed(() => invoiceStatusLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('invoices.emptyValue'));
  readonly statusVariant = invoiceStatusVariant;

  readonly items = computed(() => this.invoice()?.items ?? []);
  readonly orders = computed(() => this.invoice()?.orders ?? []);

  readonly totals = computed(() => {
    const current = this.invoice();
    return current ? invoiceTotalRows(current) : [];
  });

  readonly detailTabs = computed<readonly DetailTabDescriptor[]>(() => [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
    {
      id: 'items',
      labelKey: 'invoices.detail.items',
      icon: 'ri-list-check-2',
      count: this.items().length,
    },
    ...(this.orders().length > 0
      ? [
          {
            id: 'orders',
            labelKey: 'invoices.detail.orders',
            icon: 'ri-shopping-cart-2-line',
            count: this.orders().length,
          },
        ]
      : []),
    {
      id: 'snapshots',
      labelKey: 'invoices.detail.snapshots.title',
      icon: 'ri-camera-lens-line',
    },
    { id: 'actions', labelKey: 'invoices.detail.actions', icon: 'ri-tools-line' },
  ]);

  /** `invoices.series.<value>` catalogue labels; raw value as fallback. */
  readonly seriesLabels = translatedComputed(
    () =>
      new Map(
        InvoiceSeriesValues.map((value) => [
          value,
          this.i18n.instant(`invoices.series.${value}`),
        ]),
      ),
  );

  seriesLabel(record: Invoice): string {
    const key = record.series;
    if (key === null || key === undefined || key === '') {
      return this.dash();
    }
    return this.seriesLabels().get(key as InvoiceSeries) ?? String(key);
  }

  /**
   * `billing_snapshot` / `issuer_snapshot` are free-form JSON frozen at
   * issuance; the backend never promised a shape, so they are flattened **one
   * level** into generic key/value rows. Nested objects and arrays render as
   * their JSON text rather than being invented into a field list.
   */
  readonly billingSnapshot = computed(() => this.snapshotEntries(this.invoice()?.billing_snapshot));
  readonly issuerSnapshot = computed(() => this.snapshotEntries(this.invoice()?.issuer_snapshot));

  private snapshotEntries(snapshot: Record<string, unknown> | null | undefined) {
    if (!snapshot || typeof snapshot !== 'object') {
      return [];
    }
    return Object.entries(snapshot).map(([key, value]) => ({
      key,
      value: this.snapshotValue(value),
    }));
  }

  private snapshotValue(value: unknown): string {
    if (value === null || value === undefined || value === '') {
      return this.dash();
    }
    if (typeof value === 'string') {
      return value;
    }
    if (typeof value === 'number' || typeof value === 'boolean') {
      return String(value);
    }
    try {
      return JSON.stringify(value);
    } catch {
      return this.dash();
    }
  }

  /** Cancellable status **and** the key; either alone is not enough. */
  readonly canCancel = computed(
    () =>
      canCancelInvoice(this.invoice()?.status ?? null) &&
      this.permissions.has(this.session.tenantAdmin()?.role, INVOICE_PERMISSIONS.cancel),
  );

  readonly cancelForm = this.fb.group({
    reason: ['', [Validators.required, Validators.maxLength(1000)]],
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.invoiceId.set(id);
      if (id === null) {
        this.status.set('not-found');
        return;
      }
      this.load(id);
    });
  }

  reload(): void {
    const id = this.invoiceId();
    if (id !== null) {
      this.load(id);
    }
  }

  backToList(): void {
    void this.router.navigate(['/invoices']);
  }

  formatDate(value: string | null | undefined): string {
    return formatBackendUtcDateTime(value ?? null, this.locale, 'medium', this.dash());
  }

  downloadPdf(): void {
    const current = this.invoice();
    if (!current) {
      return;
    }
    this.pdf.download(current.id, this.api.invoicePdf(current.id), `${current.invoice_number}.pdf`);
  }

  startCancel(): void {
    this.cancelling.set(true);
    this.cancelForm.reset({ reason: '' });
    this.actionError.set(null);
  }

  abortCancel(): void {
    this.cancelling.set(false);
    this.actionError.set(null);
  }

  confirmCancel(): void {
    const id = this.invoiceId();
    if (id === null || this.busy()) {
      return;
    }

    this.cancelForm.markAllAsTouched();
    if (this.cancelForm.invalid) {
      this.actionError.set('invoices.cancel.errors.reasonRequired');
      return;
    }

    this.actionError.set(null);
    this.busy.set(true);

    this.api
      .cancelInvoice(id, { reason: this.cancelForm.getRawValue().reason }, formWriteOptions())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.cancelling.set(false);
          this.toast.success('invoices.cancel.success');
          this.load(id);
        },
        error: (error: ApiError) => {
          this.busy.set(false);
          // A 422 means the invoice moved out of a cancellable status while
          // the page was open — a payment landed, or a credit note was raised.
          if (error.statusCode === 422) {
            this.toast.error(error.message || 'invoices.cancel.errors.notCancellable');
            this.cancelling.set(false);
            this.load(id);
            return;
          }
          this.actionError.set(error.message || 'errors.generic');
        },
      });
  }

  private load(id: number): void {
    this.status.set('loading');

    this.api
      .showInvoice(id)
      .pipe(
        tap((record) => {
          if (!record) {
            this.status.set('not-found');
            return;
          }
          this.invoice.set(record);
          this.status.set('ready');
        }),
        catchError((error: ApiError) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            return of(undefined);
          }
          this.loadError.set(error.message || 'errors.generic');
          this.status.set('error');
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }
}
