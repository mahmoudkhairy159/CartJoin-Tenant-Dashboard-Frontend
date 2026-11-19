import { I18nService } from '@core/i18n/i18n.service';
import { InvoiceStatus } from '@domain/enums/invoice-status';
import { CreditNote, InvoiceItem } from '@domain/models/invoice.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { entityCommands } from '@shared/utils/entity-destinations';
import { creditNoteColumns, invoiceDocumentTitleKey, invoiceItemColumns } from './invoice-views';

const i18n = { instant: (key: string) => key } as unknown as I18nService;

describe('invoiceDocumentTitleKey', () => {
  it('distinguishes unpaid, partially paid and fully paid invoices', () => {
    expect(invoiceDocumentTitleKey(InvoiceStatus.ISSUED)).toBe('invoices.document.unpaid');
    expect(invoiceDocumentTitleKey(InvoiceStatus.PARTIALLY_PAID)).toBe('invoices.document.partiallyPaid');
    expect(invoiceDocumentTitleKey(InvoiceStatus.PAID)).toBe('invoices.document.paid');
  });
});

function creditNoteColumn(key: string): DataTableColumn<CreditNote> {
  const found = creditNoteColumns(i18n, 'en').find((candidate) => candidate.key === key);
  if (!found) {
    throw new Error(`no ${key} column`);
  }
  return found;
}

function creditNote(invoiceId: number | null): CreditNote {
  return {
    id: 12,
    tenant_id: 1,
    credit_note_number: 'CN-0001',
    invoice_id: invoiceId,
    refund_id: null,
    subtotal: '10.00',
    tax_total: '0.00',
    grand_total: '10.00',
    issued_at: null,
    pdf_ready: false,
    created_at: null,
  };
}

describe('creditNoteColumns', () => {
  it('links the invoice a credit note reverses', () => {
    const reference = creditNoteColumn('invoice_id').reference?.(creditNote(45));

    expect(reference).toEqual({ type: 'invoice', id: 45 });
    expect(entityCommands('invoice', reference?.id)).toEqual(['/invoices', 45]);
  });

  /** A credit note with no invoice id keeps the dash, never a dead link. */
  it('resolves to no link when the invoice id is missing', () => {
    const column = creditNoteColumn('invoice_id');

    expect(entityCommands('invoice', column.reference?.(creditNote(null)).id)).toBeNull();
    expect(column.cell?.(creditNote(null))).toBe('invoices.emptyValue');
  });

  /** There is no credit-note detail route, so its own id must stay text. */
  it('leaves the credit note own id unreferenced', () => {
    expect(creditNoteColumn('id').reference).toBeUndefined();
  });
});

describe('invoiceItemColumns', () => {
  it('keeps the snapshot name and links only when the catalog product still exists', () => {
    const columns = invoiceItemColumns(i18n, 'en');
    const name = columns.find((column) => column.key === 'name');
    const item = { product_id: 45, name: 'Issued product name' } as InvoiceItem;

    expect(name?.cell?.(item)).toBe('Issued product name');
    expect(entityCommands('product', name?.reference?.(item).id)).toEqual(['/products', 45]);
    expect(entityCommands('product', name?.reference?.({ ...item, product_id: null }).id)).toBeNull();
    expect(columns.filter((column) => column.reference).map((column) => column.key)).toEqual(['name']);
  });
});
