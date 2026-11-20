import { RowActionComponent } from '@shared/components/row-action/row-action.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  OnInit,
  Signal,
  inject,
} from '@angular/core';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { Invoice } from '@domain/models/invoice.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  FilterBarComponent,
  FilterBarQuery,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { CurrencyLookup } from '@shared/utils/currency-lookup';
import { ListPageController } from '@shared/utils/list-page';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { INVOICE_PERMISSIONS } from '../../invoices.permissions';
import { INVOICE_FILTER_SPEC, InvoiceFilters } from '../../models/invoice-filters.model';
import { InvoicesApiService } from '../../services/invoices-api.service';
import { createPdfDownloader } from '../../services/pdf-download';
import {
  invoiceColumns,
  invoiceFilters,
  invoiceStatusLabels,
  invoiceStatusVariant,
  pdfLabels,
} from '../invoice-views';

/**
 * Invoices the store has issued.
 *
 * **No create button.** An invoice is issued as a consequence of checkout — the
 * `invoices.issue` key exists in the catalogue but no route declares it, so
 * there is nothing for the store to trigger.
 *
 * The export is offered but says plainly what it does: it queues a real job and
 * there is no route to collect the result from, so the file will not appear
 * here.
 */
@Component({
  selector: 'app-invoice-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RowActionComponent,
    MoneyPipe,
    TranslatePipe,
    ActionButtonComponent,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    FilterBarComponent,
    HasPermissionDirective,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './invoice-list.component.html',
  styleUrl: './invoice-list.component.scss',
})
export class InvoiceListComponent implements OnInit {
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });

  private readonly api = inject(InvoicesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly currencyLookup = inject(CurrencyLookup);
  private readonly confirm = createConfirmAction();
  private readonly pdf = createPdfDownloader();

  readonly permissionsMap = INVOICE_PERMISSIONS;
  readonly pdfBusyId = this.pdf.busyId;

  private list!: ListPageController<Invoice, InvoiceFilters>;

  get status() {
    return this.list.status;
  }
  get page() {
    return this.list.page;
  }
  get errorMessage() {
    return this.list.errorMessage;
  }
  get isFiltered() {
    return this.list.isFiltered;
  }
  get filterQuery(): Signal<FilterBarQuery> {
    return this.list.filterQuery;
  }

  readonly columns = translatedComputed(() =>
    invoiceColumns(this.i18n, this.locale, (row) => this.currencyCode(row)),
  );
  readonly filterDefinitions = translatedComputed(() => invoiceFilters(this.i18n));
  readonly statusLabels = translatedComputed(() => invoiceStatusLabels(this.i18n));
  readonly pdfStateLabels = translatedComputed(() => pdfLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('invoices.emptyValue'));
  readonly statusVariant = invoiceStatusVariant;

  /** The invoice payload carries a `currency_id`, not a code. */
  currencyCode(row: Invoice): string | undefined {
    return this.currencyLookup.codeFor(row.currency_id);
  }

  ngOnInit(): void {
    this.list = new ListPageController<Invoice, InvoiceFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        filters: INVOICE_FILTER_SPEC,
        fetch: (query) => this.api.listInvoices(query),
      },
      { route: this.route, router: this.router, destroyRef: this.destroyRef },
    );
  }

  applyFilters(query: FilterBarQuery): void {
    this.list.applyFilters(query);
  }

  applyPage(event: { page: number; per_page: number }): void {
    this.list.applyPage(event);
  }

  clearFilters(): void {
    this.list.clearFilters();
  }

  retry(): void {
    this.list.retry();
  }

  detailLink(row: Invoice): (string | number)[] {
    return ['/invoices', row.id];
  }

  downloadPdf(row: Invoice): void {
    // A draft has no number and no PDF; the action is hidden for one anyway.
    if (!row.invoice_number) {
      return;
    }
    this.pdf.download(row.id, this.api.invoicePdf(row.id), `${row.invoice_number}.pdf`);
  }

  /**
   * Queues the export.
   *
   * The confirmation says what actually happens, because the backend offers no
   * way to poll or download afterwards: the job runs, and the file is collected
   * somewhere other than this dashboard.
   */
  startExport(): void {
    this.confirm.run(
      {
        title: 'invoices.export.title',
        body: 'invoices.export.prompt',
        confirmLabel: 'invoices.export.confirm',
      },
      () => this.api.startInvoiceExport(this.list.query()),
      { success: 'invoices.export.queued' },
    );
  }
}
