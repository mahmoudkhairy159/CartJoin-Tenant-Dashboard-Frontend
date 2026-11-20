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
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { CreditNote, isRefundCreditNote } from '@domain/models/invoice.model';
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
import { CurrencyLookup } from '@shared/utils/currency-lookup';
import { ListPageController } from '@shared/utils/list-page';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { CREDIT_NOTE_FILTER_SPEC, CreditNoteFilters } from '../../models/invoice-filters.model';
import { InvoicesApiService } from '../../services/invoices-api.service';
import { createPdfDownloader } from '../../services/pdf-download';
import { creditNoteColumns, creditNoteSourceLabel, pdfLabels } from '../invoice-views';

/**
 * Credit notes — the documents that reverse part or all of an invoice.
 *
 * **Entirely read-only.** A credit note is raised by the refund flow, so there
 * is no create, edit or delete here and no detail route: the resource's `show`
 * adds only its line items, which the PDF already presents better.
 */
@Component({
  selector: 'app-credit-note-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RowActionComponent,
    MoneyPipe,
    RouterLink,
    TranslatePipe,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    FilterBarComponent,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './credit-note-list.component.html',
  styleUrl: './credit-note-list.component.scss',
})
export class CreditNoteListComponent implements OnInit {
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });

  private readonly api = inject(InvoicesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly currencyLookup = inject(CurrencyLookup);
  private readonly pdf = createPdfDownloader();

  readonly pdfBusyId = this.pdf.busyId;

  private list!: ListPageController<CreditNote, CreditNoteFilters>;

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
    creditNoteColumns(this.i18n, this.locale, (row) => this.currencyCode(row)),
  );
  readonly pdfStateLabels = translatedComputed(() => pdfLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('invoices.emptyValue'));

  /** No filter controls: the only whitelisted key is a relationship scope. */
  readonly filterDefinitions = translatedComputed(() => []);

  /** The credit-note payload carries a `currency_id`, not a code. */
  currencyCode(row: CreditNote): string | undefined {
    return this.currencyLookup.codeFor(row.currency_id);
  }

  /** "Refund" or "Order cancellation"; the template links the source id. */
  sourceLabel(row: CreditNote): string {
    return creditNoteSourceLabel(row, this.i18n);
  }

  /** Refund-sourced notes link to their refund when the id arrived. */
  refundLink(row: CreditNote): (string | number)[] | null {
    return isRefundCreditNote(row) && row.refund_id ? ['/refunds', row.refund_id] : null;
  }

  /** Cancellation-sourced notes link to their order when the id arrived. */
  orderLink(row: CreditNote): (string | number)[] | null {
    return row.source_type === 'order_cancellation' && row.source_id
      ? ['/orders', row.source_id]
      : null;
  }

  ngOnInit(): void {
    this.list = new ListPageController<CreditNote, CreditNoteFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        filters: CREDIT_NOTE_FILTER_SPEC,
        fetch: (query) => this.api.listCreditNotes(query),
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

  downloadPdf(row: CreditNote): void {
    this.pdf.download(row.id, this.api.creditNotePdf(row.id), `${row.credit_note_number}.pdf`);
  }
}
