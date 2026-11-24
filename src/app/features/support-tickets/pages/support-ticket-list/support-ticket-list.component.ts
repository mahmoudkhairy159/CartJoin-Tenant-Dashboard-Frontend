import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  OnInit,
  Signal,
  inject,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { SupportTicketPriorityValues } from '@domain/enums/support-ticket-priority';
import { SupportTicketTopicValues } from '@domain/enums/support-ticket-topic';
import { SupportTicketStatusValues } from '@domain/enums/support-ticket-status';
import { SupportTicket } from '@domain/models/support-ticket.model';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
  DataTableSort,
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
import { MORPH_ACTOR_CLASSES, MORPH_ACTOR_KINDS } from '@shared/utils/morph-actor';
import {
  SUPPORT_TICKET_FILTER_SPEC,
  SUPPORT_TICKET_PAGE_SIZE_OPTIONS,
  SUPPORT_TICKET_SORTABLE_COLUMNS,
  SupportTicketFilters,
} from '../../models/support-ticket-filters.model';
import { SUPPORT_TICKET_PERMISSIONS } from '../../support-tickets.permissions';
import { SupportTicketsApiService } from '../../services/support-tickets-api.service';
import {
  supportTicketCreatorLabel,
  supportTicketCreatorLink,
  supportTicketPriorityLabels,
  supportTicketPriorityVariant,
  supportTicketStatusLabels,
  supportTicketTopicLabel,
  supportTicketStatusVariant,
} from '../support-ticket-views';

/**
 * The store's support queue.
 *
 * **Nothing is created here.** Tickets are raised by customers through the
 * customer guard; this surface reads them and answers them, so there is no
 * "add" control and no empty-state action.
 *
 * **No export.** Unlike the platform admin queue, this guard has neither an
 * export route nor an export permission key.
 *
 * `id`, `status`, `priority` and `created_at` sort server-side — the columns
 * `indexSortableColumns()` accepts that physically exist on `support_tickets`.
 * An unsupported `sortBy` is silently ignored rather than rejected, so nothing
 * else is marked sortable.
 */
@Component({
  selector: 'app-support-ticket-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    FilterBarComponent,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './support-ticket-list.component.html',
  styleUrl: './support-ticket-list.component.scss',
})
export class SupportTicketListComponent implements OnInit {
  private readonly api = inject(SupportTicketsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);

  readonly permissions = SUPPORT_TICKET_PERMISSIONS;
  readonly statusVariant = supportTicketStatusVariant;
  readonly priorityVariant = supportTicketPriorityVariant;

  private list!: ListPageController<SupportTicket, SupportTicketFilters>;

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
  get sortState() {
    return this.list.sortState;
  }

  readonly sortableColumns = SUPPORT_TICKET_SORTABLE_COLUMNS;
  readonly pageSizeOptions = SUPPORT_TICKET_PAGE_SIZE_OPTIONS;

  readonly statusLabels = translatedComputed(() => supportTicketStatusLabels(this.i18n));
  readonly priorityLabels = translatedComputed(() => supportTicketPriorityLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('supportTickets.emptyValue'));

  readonly columns = translatedComputed<readonly DataTableColumn<SupportTicket>[]>(() => {
    const dash = this.i18n.instant('supportTickets.emptyValue');

    return [
      {
        key: 'id',
        header: this.i18n.instant('supportTickets.columns.reference'),
        align: 'end',
        // Tickets carry no public number; the id is the reference the operator quotes.
        cell: (row) => `#${row.id}`,
      },
      { key: 'subject', header: this.i18n.instant('supportTickets.columns.subject') },
      { key: 'status', header: this.i18n.instant('supportTickets.columns.status') },
      { key: 'priority', header: this.i18n.instant('supportTickets.columns.priority') },
      {
        key: 'topic',
        header: this.i18n.instant('supportTickets.workflow.topic'),
        cell: (row) => row.topic ? supportTicketTopicLabel(row.topic, this.i18n) : dash,
      },
      {
        key: 'sla_overdue',
        header: this.i18n.instant('supportTickets.workflow.sla'),
        cell: (row) => row.sla_overdue ? this.i18n.instant('supportTickets.workflow.overdue') : dash,
      },
      {
        key: 'assigned',
        header: this.i18n.instant('supportTickets.workflow.owner'),
        cell: (row) => row.assigned?.name || (row.assigned?.id ? `#${row.assigned.id}` : this.i18n.instant('supportTickets.workflow.unassigned')),
      },
      {
        key: 'creator',
        header: this.i18n.instant('supportTickets.columns.raisedBy'),
        cell: (row) => supportTicketCreatorLabel(row.creator, this.i18n),
        // A customer is the only creator kind with a page on this surface;
        // `supportTicketCreatorLink` returns null for every other actor, and a
        // null id keeps the label rendering as plain text.
        reference: (row) => {
          const type = supportTicketCreatorLink(row.creator);
          return { type: type ?? 'user', id: type ? row.creator?.id : null };
        },
      },
      {
        key: 'created_at',
        header: this.i18n.instant('supportTickets.columns.raisedAt'),
        cell: (row) => formatBackendUtcDateTime(row.created_at, this.locale, 'medium', dash),
      },
      { key: 'actions', header: this.i18n.instant('table.columns.actions'), align: 'end' },
    ];
  });

  readonly filterDefinitions = translatedComputed<readonly FilterDefinition[]>(() => {
    const statuses = supportTicketStatusLabels(this.i18n);
    const priorities = supportTicketPriorityLabels(this.i18n);

    return [
      {
        key: 'status',
        label: this.i18n.instant('supportTickets.filters.status'),
        options: SupportTicketStatusValues.map((value) => ({
          label: statuses[value] ?? String(value),
          value,
        })),
      },
      {
        key: 'priority',
        label: this.i18n.instant('supportTickets.filters.priority'),
        options: SupportTicketPriorityValues.map((value) => ({
          label: priorities[value] ?? String(value),
          value,
        })),
      },
      {
        key: 'topic',
        label: this.i18n.instant('supportTickets.workflow.topic'),
        options: SupportTicketTopicValues.map((value) => ({
          value, label: supportTicketTopicLabel(value, this.i18n),
        })),
      },
      {
        key: 'unassigned',
        label: this.i18n.instant('supportTickets.workflow.owner'),
        options: [{ value: 1, label: this.i18n.instant('supportTickets.workflow.unassigned') }],
      },
      {
        key: 'mine',
        label: this.i18n.instant('supportTickets.workflow.myQueue'),
        options: [{ value: 1, label: this.i18n.instant('supportTickets.workflow.assignedToMe') }],
      },
      {
        key: 'slaOverdue',
        label: this.i18n.instant('supportTickets.workflow.sla'),
        options: [{ value: 1, label: this.i18n.instant('supportTickets.workflow.overdue') }],
      },
      {
        // The value sent is the fully-qualified class name the filter compares
        // against; the label is the short kind. See `morph-actor`.
        key: 'creatorType',
        label: this.i18n.instant('supportTickets.filters.raisedBy'),
        options: MORPH_ACTOR_KINDS.map((kind) => ({
          label: this.i18n.instant(`supportTickets.actors.${kind}`),
          value: MORPH_ACTOR_CLASSES[kind],
        })),
      },
      {
        // `whereBetween('created_at', $dates)`. The URL carries the pair as one
        // `from,to` scalar and the API service splits it into the
        // `dateRange[0]`/`dateRange[1]` array Laravel requires.
        kind: 'date-range',
        key: 'dateRange',
        label: this.i18n.instant('supportTickets.filters.dateRange'),
      },
    ];
  });

  ngOnInit(): void {
    this.list = new ListPageController<SupportTicket, SupportTicketFilters>(
      {
        filters: SUPPORT_TICKET_FILTER_SPEC,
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

  applySort(sort: DataTableSort | null): void {
    this.list.applySort(sort);
  }

  clearFilters(): void {
    this.list.clearFilters();
  }

  retry(): void {
    this.list.retry();
  }

  detailLink(row: SupportTicket): (string | number)[] {
    return ['/support-tickets', row.id];
  }

  formatDate(value: string | null | undefined): string {
    return formatBackendUtcDateTime(value, this.locale, 'medium', this.dash());
  }
}
