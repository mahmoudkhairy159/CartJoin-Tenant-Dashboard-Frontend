import { PlanActionStatusComponent, TenantFeatureAccessStore } from '@core/authorization/tenant-feature-access.store';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  OnInit,
  Signal,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { SessionStore } from '@core/auth/session.store';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { Webhook } from '@domain/models/webhook.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
} from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  FilterBarComponent,
  FilterBarQuery,
  FilterDefinition,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { ListPageController } from '@shared/utils/list-page';
import { WEBHOOK_FILTER_SPEC, WebhookFilters } from '../../models/webhook-filters.model';
import { WEBHOOK_DELIVERY_PERMISSIONS, WEBHOOK_PERMISSIONS } from '../../webhooks.permissions';
import { WebhooksApiService } from '../../services/webhooks-api.service';
import { webhookHealth, webhookHealthLabels, webhookHealthVariant } from '../webhook-views';
import { webhookEventLabel } from '../../webhook-event-label.pipe';

/**
 * The store's outbound webhook subscriptions.
 *
 * The health chip collapses three related states — blocked, inactive, failing —
 * into the one an operator needs first: a **blocked** webhook stays blocked
 * whatever `is_active` says, and nothing on this guard can unblock it
 * (`blocked_at` is `prohibited` on both write requests).
 *
 * `blocked` and `disabled` filter on `whereNull` / `whereNotNull`, so `0`
 * means "not blocked" rather than "any" — the options say which.
 */
@Component({
  selector: 'app-webhook-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PlanActionStatusComponent,
    RouterLink,
    TranslatePipe,
    MatButtonModule,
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
  templateUrl: './webhook-list.component.html',
  styleUrl: './webhook-list.component.scss',
})
export class WebhookListComponent implements OnInit {
  readonly access = inject(TenantFeatureAccessStore);
  private readonly api = inject(WebhooksApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly permissionService = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly confirm = createConfirmAction();
  private readonly locale = inject(LOCALE_ID);

  readonly permissions = WEBHOOK_PERMISSIONS;
  readonly deliveryPermissions = WEBHOOK_DELIVERY_PERMISSIONS;
  readonly health = webhookHealth;
  readonly healthVariant = webhookHealthVariant;

  private list!: ListPageController<Webhook, WebhookFilters>;

  get status() {
    return this.list.status;
  }
  get page() {
    return this.list.page;
  }
  get errorMessage(): Signal<string> {
    return this.list.errorMessage;
  }
  get isFiltered() {
    return this.list.isFiltered;
  }
  get filterQuery(): Signal<FilterBarQuery> {
    return this.list.filterQuery;
  }

  readonly healthLabels = translatedComputed(() => webhookHealthLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('webhooks.emptyValue'));

  readonly columns = translatedComputed<readonly DataTableColumn<Webhook>[]>(() => {
    const dash = this.i18n.instant('webhooks.emptyValue');

    return [
      { key: 'url', header: this.i18n.instant('webhooks.columns.url') },
      {
        key: 'events',
        header: this.i18n.instant('webhooks.columns.events'),
        cell: (row) => row.events.length,
        align: 'end',
      },
      { key: 'health', header: this.i18n.instant('webhooks.columns.health') },
      {
        key: 'last_triggered_at',
        header: this.i18n.instant('webhooks.columns.lastTriggered'),
        cell: (row) => formatBackendUtcDateTime(row.last_triggered_at, this.locale, 'medium', dash),
      },
      {
        key: 'last_status_code',
        header: this.i18n.instant('webhooks.columns.lastStatus'),
        cell: (row) => row.last_status_code ?? dash,
        align: 'end',
      },
      { key: 'actions', header: this.i18n.instant('table.columns.actions'), align: 'end' },
    ];
  });

  readonly eventNames = signal<readonly string[]>([]);

  readonly filterDefinitions = translatedComputed<readonly FilterDefinition[]>(() => [
    {
      key: 'isActive',
      label: this.i18n.instant('webhooks.filters.status'),
      options: [
        { label: this.i18n.instant('status.active'), value: 1 },
        { label: this.i18n.instant('status.inactive'), value: 0 },
      ],
    },
    {
      // `1` is `whereNotNull`, `0` is `whereNull` — neither means "any".
      key: 'blocked',
      label: this.i18n.instant('webhooks.filters.blocked'),
      options: [
        { label: this.i18n.instant('webhooks.filters.blockedOnly'), value: 1 },
        { label: this.i18n.instant('webhooks.filters.notBlocked'), value: 0 },
      ],
    },
    {
      key: 'event',
      label: this.i18n.instant('webhooks.filters.event'),
      options: this.eventNames().map((event) => ({ label: webhookEventLabel(this.i18n, event), value: event })),
    },
  ]);

  readonly emptyActionLabel = computed(() =>
    this.permissionService.has(this.session.tenantAdmin()?.role, this.permissions.create) && !this.access.reason('tenant.webhooks.create')
      ? this.i18n.instant('webhooks.actions.create')
      : null,
  );

  ngOnInit(): void {
    this.api.eventCatalog().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (catalog) => this.eventNames.set(catalog?.events.map((event) => event.name) ?? []),
      error: () => this.eventNames.set([]),
    });
    this.list = new ListPageController<Webhook, WebhookFilters>(
      {
        filters: WEBHOOK_FILTER_SPEC,
        fetch: (query) => this.api.listRecords(query),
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

  create(): void {
    if (this.access.reason('tenant.webhooks.create')) return;
    void this.router.navigate(['/webhooks/new']);
  }

  detailLink(row: Webhook): (string | number)[] {
    return ['/webhooks', row.id];
  }

  editLink(row: Webhook): (string | number)[] {
    return ['/webhooks', row.id, 'edit'];
  }

  formatDate(value: string | null | undefined): string {
    return formatBackendUtcDateTime(value, this.locale, 'medium', this.dash());
  }

  confirmDelete(row: Webhook): void {
    this.confirm.run(
      {
        title: 'webhooks.delete.title',
        body: 'webhooks.delete.prompt',
        bodyParams: { url: row.url ?? `#${row.id}` },
        confirmLabel: 'webhooks.delete.confirm',
        destructive: true,
      },
      () => this.api.destroyRecord(row.id),
      { success: 'webhooks.delete.success', onSuccess: () => this.list.retry() },
    );
  }
}
