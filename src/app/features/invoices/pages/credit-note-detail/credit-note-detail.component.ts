import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { HttpContext } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, of, tap } from 'rxjs';

import { SKIP_FORBIDDEN_TOAST } from '@core/interceptors/error.interceptor';
import { SKIP_GLOBAL_LOADING } from '@core/interceptors/loading.interceptor';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { CreditNote, Invoice, isRefundCreditNote } from '@domain/models/invoice.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { createPdfDownloader } from '../../services/pdf-download';
import { CurrencyLookup } from '@shared/utils/currency-lookup';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { CREDIT_NOTE_PERMISSIONS } from '../../invoices.permissions';
import { InvoicesApiService } from '../../services/invoices-api.service';
import { creditNoteItemColumns, creditNoteSourceLabel, pdfLabels } from '../invoice-views';

/**
 * One credit note — the document that reverses part or all of an invoice.
 *
 * **Read-only**, like its list: a credit note is raised by the refund flow,
 * never from here, and the only action is the PDF download.
 *
 * The note shows **where it came from**, linked: a refund note links to the
 * refund (`refund_id`, falling back to `source_id`), a cancellation note to
 * the cancelled order (`source_id`). The payload serializes no `currency_id`,
 * so when the note arrives without one the parent invoice is read for it —
 * best effort and quiet, because a role may hold `credit-notes.show` without
 * `invoices.show`; without either the money renders bare rather than guessed.
 */
@Component({
  selector: 'app-credit-note-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MoneyPipe,
    RouterLink,
    TranslatePipe,
    ActionButtonComponent,
    DataTableComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    EntityCardComponent,
    EntityLinkComponent,
    StatusChipComponent,
  ],
  templateUrl: './credit-note-detail.component.html',
  styleUrl: './credit-note-detail.component.scss',
})
export class CreditNoteDetailComponent {
  private readonly api = inject(InvoicesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly currencyLookup = inject(CurrencyLookup);
  private readonly pdf = createPdfDownloader();
  private readonly destroyRef = inject(DestroyRef);

  readonly pdfBusyId = this.pdf.busyId;
  readonly permissionsMap = CREDIT_NOTE_PERMISSIONS;

  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly note = signal<CreditNote | null>(null);
  readonly noteId = signal<number | null>(null);
  /** The parent invoice supplies its display number and, when needed, currency. */
  private readonly invoice = signal<Invoice | null>(null);

  invoiceLinkLabel(note: CreditNote): string {
    const number = note.invoice_number || this.invoice()?.invoice_number;
    return number || this.i18n.instant('creditNotes.detail.invoiceReference', { id: note.invoice_id });
  }

  readonly dash = translatedComputed(() => this.i18n.instant('invoices.emptyValue'));
  readonly pdfStateLabels = translatedComputed(() => pdfLabels(this.i18n));

  readonly items = computed(() => this.note()?.items ?? []);
  readonly itemColumns = translatedComputed(() =>
    creditNoteItemColumns(this.i18n, this.locale, () => this.currencyCode()),
  );

  /**
   * The note's currency when the payload carries one, otherwise the parent
   * invoice's — the note shares its invoice's currency by construction.
   */
  readonly currencyCode = computed(() => {
    const note = this.note();
    const own = this.currencyLookup.codeFor(note?.currency_id ?? null);
    return own ?? this.currencyLookup.codeFor(this.invoice()?.currency_id ?? null);
  });

  /** "Refund" or "Order cancellation". */
  sourceLabel(note: CreditNote): string {
    return creditNoteSourceLabel(note, this.i18n);
  }

  /** Refund-sourced notes link to their refund when an id arrived. */
  refundLink(note: CreditNote): (string | number)[] | null {
    const id = note.refund_id ?? (isRefundCreditNote(note) ? note.source_id : null);
    return id ? ['/refunds', id] : null;
  }

  /** Cancellation-sourced notes link to their order when an id arrived. */
  orderLink(note: CreditNote): (string | number)[] | null {
    return note.source_type === 'order_cancellation' && note.source_id
      ? ['/orders', note.source_id]
      : null;
  }

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.noteId.set(id);
      if (id === null) {
        this.status.set('not-found');
        return;
      }
      this.load(id);
    });
  }

  reload(): void {
    const id = this.noteId();
    if (id !== null) {
      this.load(id);
    }
  }

  backToList(): void {
    void this.router.navigate(['/invoices/credit-notes']);
  }

  formatDate(value: string | null): string {
    return formatBackendUtcDateTime(value, this.locale, 'medium', this.dash());
  }

  downloadPdf(): void {
    const note = this.note();
    if (!note) {
      return;
    }
    this.pdf.download(note.id, this.api.creditNotePdf(note.id), `${note.credit_note_number}.pdf`);
  }

  private load(id: number): void {
    this.status.set('loading');
    this.invoice.set(null);

    this.api
      .showCreditNote(id)
      .pipe(
        tap((record) => {
          if (!record) {
            this.status.set('not-found');
            return;
          }
          this.note.set(record);
          this.status.set('ready');
          // Read the parent for its invoice number and, if needed, currency.
          const needsCurrency = record.currency_id === null || record.currency_id === undefined;
          if (record.invoice_id && (!record.invoice_number || needsCurrency)) {
            this.fetchParentCurrency(record.invoice_id);
          }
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

  /** Neither the global forbidden toast nor the loading bar: decoration only. */
  private fetchParentCurrency(invoiceId: number): void {
    this.api
      .showInvoice(invoiceId, {
        context: new HttpContext().set(SKIP_FORBIDDEN_TOAST, true).set(SKIP_GLOBAL_LOADING, true),
      })
      .pipe(
        catchError(() => of<Invoice | undefined>(undefined)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((invoice) => {
        if (invoice) {
          this.invoice.set(invoice);
        }
      });
  }
}
