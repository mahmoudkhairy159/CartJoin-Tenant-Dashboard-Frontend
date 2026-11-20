import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { map } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { numericRouteId } from '@shared/utils/route-params';
import { OperationsApiService } from './operations-api.service';
import { OperationsPage } from './operations.models';
import { ReconciliationDetailComponent } from './reconciliation-detail.component';
import { ReconciliationCase, ReconciliationSelection } from './reconciliation.models';
import { RECONCILIATION_PERMISSIONS } from './reconciliation.permissions';

interface HistoryScope {
  sourceId: number;
  tenantId: number;
  actorId: number;
}

@Component({
  selector: 'app-reconciliation-history',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ActionButtonComponent,
    AlertComponent,
    EntityCardComponent,
    LoadingBlockComponent,
    ReconciliationDetailComponent,
    StatusChipComponent,
    TranslatePipe,
  ],
  templateUrl: './reconciliation-history.component.html',
})
export class ReconciliationHistoryComponent {
  private readonly api = inject(OperationsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly session = inject(SessionStore);
  private readonly permissions = inject(PermissionService);
  private readonly sourceId = toSignal(
    this.route.paramMap.pipe(map((p) => numericRouteId(p.get('id')))),
  );

  readonly queue =
    this.route.snapshot.data['reconciliationArea'] === 'refund'
      ? 'refund-reconciliation'
      : 'payment-reconciliation';
  readonly scope = computed<HistoryScope | null>(() => {
    const actor = this.session.tenantAdmin();
    const sourceId = this.sourceId();
    return sourceId &&
      actor?.tenant_id &&
      this.permissions.has(actor.role, RECONCILIATION_PERMISSIONS[this.queue].show)
      ? { sourceId, tenantId: actor.tenant_id, actorId: actor.id }
      : null;
  });

  private readonly request = signal<{ scope: HistoryScope; page: number } | null>(null);
  private readonly refresh = signal(0);
  private readonly response = signal<{
    scope: HistoryScope;
    page: number;
    version: number;
    cases: OperationsPage<ReconciliationCase> | null;
  } | null>(null);
  private readonly selectedId = signal<string | null>(null);
  private readonly pageNumber = computed(() => {
    const request = this.request();
    return request?.scope === this.scope() ? (request?.page ?? 1) : 1;
  });

  readonly result = computed(() => {
    const response = this.response();
    return response?.scope === this.scope() &&
      response?.page === this.pageNumber() &&
      response.version === this.refresh()
      ? response
      : null;
  });

  readonly selection = computed<ReconciliationSelection | null>(() => {
    const id = this.selectedId();
    const result = this.result();
    return result && id && result.cases?.items.some((item) => item.id === id)
      ? { id, queue: this.queue, tenantId: result.scope.tenantId }
      : null;
  });

  constructor() {
    effect((onCleanup) => {
      const scope = this.scope();
      const page = this.pageNumber();
      const version = this.refresh();
      this.selectedId.set(null);
      if (!scope) return;

      const finish = (cases: OperationsPage<ReconciliationCase> | null) => {
        this.response.set({ scope, page, version, cases });
      };
      const request = this.api.reconciliationHistory(this.queue, scope.sourceId, page).subscribe({
        next: (cases) => {
          finish(
            cases?.pagination &&
              Array.isArray(cases.items) &&
              cases.items.every(
                (item) =>
                  item.tenant_id === scope.tenantId && this.matchesSource(item, scope.sourceId),
              )
              ? cases
              : null,
          );
        },
        error: () => finish(null),
      });
      onCleanup(() => request.unsubscribe());
    });
  }

  loadPage(page: number): void {
    const scope = this.scope();
    if (scope) this.request.set({ scope, page });
  }

  retry(): void {
    this.refresh.update((value) => value + 1);
  }

  select(id: string | null): void {
    this.selectedId.set(id);
  }

  private matchesSource(item: ReconciliationCase, sourceId: number): boolean {
    if (this.queue === 'refund-reconciliation') return item.refund_id === sourceId;

    return (
      item.payment_id === sourceId ||
      (item.payment_id === null &&
        item.kind === 'hosted_attempt_unknown' &&
        item.matched_source_id === sourceId)
    );
  }
}
