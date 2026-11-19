import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { INVOICE_SEQUENCE_PERMISSIONS } from '../../invoices.permissions';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { Paginated } from '@core/models/paginated.model';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
  DataTablePageEvent,
} from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { InvoiceSequenceAuditService } from '../../services/invoice-sequence-audit.service';
import {
  INVOICE_SEQUENCE_EXCEPTION_LABELS,
  InvoiceSequenceCohort,
  InvoiceSequenceDocument,
  InvoiceSequenceDocumentType,
  InvoiceSequenceException,
  InvoiceSequenceExceptionPage,
  invoiceSequenceRange,
  invoiceSequenceSeriesLabel,
} from '../../services/invoice-sequence.models';

const PAGE_SIZE = 10;

@Component({
  selector: 'app-invoice-sequence-findings',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    EntityLinkComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    DatePipe,
  ],
  templateUrl: './invoice-sequence-findings.component.html',
})
export class InvoiceSequenceFindingsComponent {
  private readonly api = inject(InvoiceSequenceAuditService);
  private readonly session = inject(SessionStore);
  private readonly permissions = inject(PermissionService);
  private readonly i18n = inject(I18nService);

  readonly cohort = input<InvoiceSequenceCohort | null>(null);

  readonly reloadVersion = input(0);

  private readonly scope = computed(() => {
    const actor = this.session.tenantAdmin();
    if (!actor || !this.permissions.has(actor.role, INVOICE_SEQUENCE_PERMISSIONS.show)) return null;
    const cohort = this.cohort();
    if (cohort && cohort.tenant_id !== actor.tenant_id) return null;
    return {
      actorId: actor.id,
      tenantId: actor.tenant_id,
      series: cohort?.series,
      period: cohort?.period,
    };
  });

  private readonly page = linkedSignal({
    source: this.scope,
    computation: (): DataTablePageEvent => ({ page: 1, per_page: PAGE_SIZE }),
  });
  private readonly reloadCount = signal(0);
  private readonly request = computed(() => ({
    scope: this.scope(),
    page: this.page(),
    version: this.reloadVersion() + this.reloadCount(),
  }));
  private readonly response = signal<{
    request: ReturnType<InvoiceSequenceFindingsComponent['request']>;
    result: InvoiceSequenceExceptionPage | null;
  } | null>(null);

  private readonly selected = linkedSignal({
    source: this.request,
    computation: (): InvoiceSequenceException | null => null,
  });
  private readonly documentRetryCount = signal(0);
  private readonly documentRequest = computed(() => ({
    source: this.selected(),
    scope: this.scope(),
    version: this.documentRetryCount(),
  }));
  private readonly documentResponse = signal<{
    request: ReturnType<InvoiceSequenceFindingsComponent['documentRequest']>;
    result: InvoiceSequenceDocument | null;
  } | null>(null);

  readonly canRead = computed(() => this.scope() !== null);
  readonly result = computed(() => {
    const response = this.response();
    return response?.request === this.request() ? response.result : undefined;
  });
  readonly data = computed<Paginated<InvoiceSequenceException> | null>(() => {
    const result = this.result();
    if (!result) return null;
    const items = result.findings.data;
    const pagination = result.findings.pagination;
    const offset = (pagination.current_page - 1) * pagination.per_page;
    return {
      items,
      pagination: {
        ...pagination,
        from: items.length > 0 ? offset + 1 : null,
        to: items.length > 0 ? offset + items.length : null,
      },
    };
  });
  readonly selectedDocument = this.selected.asReadonly();
  readonly document = computed(() => {
    const response = this.documentResponse();
    return response?.request === this.documentRequest() ? response.result : undefined;
  });

  readonly columns = translatedComputed<readonly DataTableColumn<InvoiceSequenceException>[]>(
    () => [
      { key: 'kind', header: this.i18n.instant('invoices.sequences.findings.kind') },
      { key: 'series', header: this.i18n.instant('invoices.sequences.columns.series') },
      { key: 'period', header: this.i18n.instant('invoices.sequences.columns.period') },
      {
        key: 'range',
        header: this.i18n.instant('invoices.sequences.findings.range'),
        align: 'end',
      },
      { key: 'document', header: this.i18n.instant('invoices.sequences.findings.document') },
      { key: 'audited_at', header: this.i18n.instant('invoices.sequences.snapshotAt') },
    ],
  );

  readonly range = invoiceSequenceRange;
  readonly seriesLabel = invoiceSequenceSeriesLabel;

  constructor() {
    effect((onCleanup) => {
      const request = this.request();
      const scope = request.scope;
      if (!scope) return;

      const subscription = this.api
        .findings({
          series: scope.series,
          period: scope.period,
          page: request.page.page,
          perPage: request.page.per_page,
        })
        .subscribe({
          next: (result) => {
            const valid =
              result?.findings?.pagination &&
              Array.isArray(result.findings.data) &&
              (scope.tenantId === null ||
                result.findings.data.every((row) => row.tenant_id === scope.tenantId));
            this.response.set({ request, result: valid ? result : null });
          },
          error: () => this.response.set({ request, result: null }),
        });
      onCleanup(() => subscription.unsubscribe());
    });

    effect((onCleanup) => {
      const request = this.documentRequest();
      const row = request.source;
      if (!request.scope || !row || !this.hasDocument(row)) return;

      const subscription = this.api.document(row.document_type, row.document_id).subscribe({
        next: (result) => {
          const expected =
            result &&
            result.tenant_id === row.tenant_id &&
            result.document_type === row.document_type &&
            result.document_id === row.document_id &&
            Array.isArray(result.exceptions);
          this.documentResponse.set({ request, result: expected ? result : null });
        },
        error: () => this.documentResponse.set({ request, result: null }),
      });
      onCleanup(() => subscription.unsubscribe());
    });
  }

  showDocument(row: InvoiceSequenceException): void {
    if (this.hasDocument(row) && this.data()?.items.includes(row)) this.selected.set(row);
  }

  hasDocument(
    row: InvoiceSequenceException,
  ): row is InvoiceSequenceException & {
    document_type: InvoiceSequenceDocumentType;
    document_id: number;
  } {
    return (
      (row.document_type === 'invoice' || row.document_type === 'credit_note') &&
      typeof row.document_id === 'number' &&
      Number.isSafeInteger(row.document_id) &&
      row.document_id > 0
    );
  }

  kindLabel(kind: string): string {
    return INVOICE_SEQUENCE_EXCEPTION_LABELS[kind] ?? 'invoices.sequences.kind.unknown';
  }

  changePage(page: DataTablePageEvent): void {
    this.page.set(page);
  }

  retry(): void {
    this.reloadCount.update((count) => count + 1);
  }

  closeDocument(): void {
    this.selected.set(null);
  }

  retryDocument(): void {
    this.documentRetryCount.update((count) => count + 1);
  }
}
