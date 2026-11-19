import { DOCUMENT, DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
} from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { INVOICE_SEQUENCE_PERMISSIONS } from '../../invoices.permissions';
import { InvoiceSequenceAuditService } from '../../services/invoice-sequence-audit.service';
import { InvoiceSequenceCohort } from '../../services/invoice-sequence.models';
import { InvoiceSequenceFindingsComponent } from './invoice-sequence-findings.component';

@Component({
  selector: 'app-invoice-sequence-integrity',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    InvoiceSequenceFindingsComponent,
    LoadingBlockComponent,
    DatePipe,
    StatusChipComponent,
    TranslatePipe,
  ],
  templateUrl: './invoice-sequence-integrity.component.html',
})
export class InvoiceSequenceIntegrityComponent {
  private readonly api = inject(InvoiceSequenceAuditService);
  private readonly session = inject(SessionStore);
  private readonly permissions = inject(PermissionService);
  private readonly i18n = inject(I18nService);
  private readonly document = inject(DOCUMENT);
  private readonly scope = computed(() => {
    const actor = this.session.tenantAdmin();
    return actor && this.permissions.has(actor.role, INVOICE_SEQUENCE_PERMISSIONS.show)
      ? { actorId: actor.id, tenantId: actor.tenant_id }
      : null;
  });
  readonly canRead = computed(() => this.scope() !== null);
  readonly reloadVersion = signal(0);
  private readonly request = computed(() => ({
    scope: this.scope(),
    version: this.reloadVersion(),
  }));
  private readonly response = signal<{
    request: ReturnType<InvoiceSequenceIntegrityComponent['request']>;
    rows: InvoiceSequenceCohort[] | null;
  } | null>(null);

  readonly rows = computed(() => {
    const response = this.response();
    return response?.request === this.request() ? response.rows : undefined;
  });

  readonly selectedCohort = linkedSignal({
    source: this.scope,
    computation: (): InvoiceSequenceCohort | null => null,
  });

  readonly columns = translatedComputed<readonly DataTableColumn<InvoiceSequenceCohort>[]>(() => [
    { key: 'series', header: this.i18n.instant('invoices.sequences.columns.series') },
    { key: 'period', header: this.i18n.instant('invoices.sequences.columns.period') },
    {
      key: 'last_number',
      header: this.i18n.instant('invoices.sequences.columns.lastNumber'),
      align: 'end',
    },
    {
      key: 'expected_count',
      header: this.i18n.instant('invoices.sequences.columns.expectedCount'),
      align: 'end',
    },
    { key: 'state', header: this.i18n.instant('invoices.sequences.columns.state') },
    { key: 'audited_at', header: this.i18n.instant('invoices.sequences.snapshotAt') },
    { key: 'policy_version', header: this.i18n.instant('invoices.sequences.policy') },
    { key: 'findings', header: this.i18n.instant('invoices.sequences.findings.title') },
  ]);

  constructor() {
    effect((onCleanup) => {
      const request = this.request();
      if (!request.scope) return;
      const tenantId = request.scope.tenantId;

      const subscription = this.api.cohorts().subscribe({
        next: (rows) =>
          this.response.set({
            request,
            rows:
              Array.isArray(rows) && rows.every((row) => row.tenant_id === tenantId) ? rows : null,
          }),
        error: () => this.response.set({ request, rows: null }),
      });
      onCleanup(() => subscription.unsubscribe());
    });
  }

  retry(): void {
    this.reloadVersion.update((count) => count + 1);
  }

  showFindings(cohort: InvoiceSequenceCohort): void {
    if (!this.rows()?.includes(cohort)) return;
    this.selectedCohort.set(cohort);
    this.document.getElementById('invoice-sequence-findings')?.scrollIntoView?.({ block: 'start' });
  }
}
