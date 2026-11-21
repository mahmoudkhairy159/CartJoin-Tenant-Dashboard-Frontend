import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import {
  EntityReference,
  ENTITY_DESTINATIONS,
  entityCommands,
} from '@shared/utils/entity-destinations';
import { NgTemplateOutlet } from '@angular/common';
import { CdkScrollable } from '@angular/cdk/scrolling';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Directive,
  TemplateRef,
  computed,
  contentChildren,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MatSortModule, Sort, SortDirection } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import { Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';

import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { Paginated } from '@core/models/paginated.model';
import { PaginatorComponent } from '@shared/components/paginator/paginator.component';
import { DataTableCellContext, DataTableCellDirective } from './data-table-cell.directive';

/**
 * Elements a row click must not hijack — they already do their own thing.
 * `app-entity-link` is listed as well as `a`: the link may be projected, so
 * the anchor is a descendant and a click landing on the host element (its
 * padding) would otherwise fall through to the row and double-navigate.
 */
const INTERACTIVE_SELECTOR =
  'a, button, input, textarea, select, label, [role="button"], [role="menuitem"], [role="switch"], [role="checkbox"], .mat-mdc-menu-trigger, [mat-menu-trigger], .mat-mdc-select, app-entity-link, mat-checkbox, mat-slide-toggle';

export interface DataTableColumn<T extends object> {
  reference?: (row: T) => EntityReference;
  /** The cell template links only its label so adjacent actions remain independent. */
  cellOwnsReference?: boolean;
  referenceName?: (row: T) => string | null | undefined;
  key: string;
  header: string;
  cell?: (row: T) => string | number | null | undefined;
  /** Right-align the column; numerics scan better against a shared edge. */
  align?: 'start' | 'end';
}

/**
 * Rows past this index share one delay, so a 50-row page settles as fast as
 * a 13-row one instead of tailing off for seconds.
 */
const STAGGER_INDEX_CAP = 12;

/**
 * How long the first-paint stagger stays armed: the shared
 * `--app-motion-duration` (~200ms) plus the capped tail
 * (12 steps × `--app-motion-stagger-step` 35ms ≈ 420ms), with headroom.
 * After this the class comes off so refetches, sorts and filters never
 * re-animate rows that are already on screen.
 */
const STAGGER_SETTLE_MS = 700;

export interface DataTablePageEvent {
  page: number;
  per_page: number;
}

/** Server-side sort state, mirrored from/to the URL query. */
export interface DataTableSort {
  field: string;
  direction: 'asc' | 'desc';
}

/**
 * Marks projected content as the table card's header title
 * (Tagus `mat-card-header` > `h5`), e.g.
 * `<h2 appDataTableTitle>Admins</h2>`. The header renders only when a title
 * or actions are projected.
 */
@Directive({
  selector: '[appDataTableTitle]',
  standalone: true,
})
export class DataTableTitleDirective {}

/** Marks projected content as the table card's header actions (right side). */
@Directive({
  selector: '[appDataTableActions]',
  standalone: true,
})
export class DataTableActionsDirective {}

@Component({
  selector: 'app-data-table',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CdkScrollable,
    NgTemplateOutlet,
    EntityLinkComponent,
    MatCardModule,
    MatSortModule,
    MatTableModule,
    PaginatorComponent,
  ],
  template: `
    <!-- recent-orders pattern: a projected title/actions slot renders the
         Tagus card header around the table chrome. -->
    @if (hasHeader()) {
      <mat-card class="tagus-card">
        <mat-card-header>
          <h5 class="mb-0"><ng-content select="[appDataTableTitle]" /></h5>
          <div class="d-flex align-items-center">
            <ng-content select="[appDataTableActions]" />
          </div>
        </mat-card-header>

        <mat-card-content>
          <ng-container [ngTemplateOutlet]="tableChrome" />
        </mat-card-content>
      </mat-card>
    } @else {
      <!-- dt-tasks pattern: the chrome alone, for hosts that already supply
           their own Tagus card and header around the table. -->
      <ng-container [ngTemplateOutlet]="tableChrome" />
    }

    <ng-template #tableChrome>
      <div cdkScrollable class="mat-elevation-z8 tagus-mat-table" [class.tagus-mat-table--compact]="compact()">
        <table
          mat-table
          matSort
          [class.app-stagger-in]="staggerIn()"
          [attr.aria-label]="tableLabel() || null"
          [dataSource]="items()"
          [matSortActive]="sort()?.field ?? ''"
          [matSortDirection]="matSortDirection()"
          (matSortChange)="onSort($event)"
        >
          @for (column of visibleColumns(); track column.key) {
            <ng-container [matColumnDef]="column.key">
              <!--
                Always a sort header, disabled for non-sortable columns: the
                header cells render in the table's row outlet, whose views do
                not re-create when an @if branch input flips after first
                render, so two separate th templates would go stale.
                mat-sort-header announces sort state via aria-sort.
              -->
              <th
                mat-header-cell
                *matHeaderCellDef
                mat-sort-header
                scope="col"
                [disabled]="!isSortable(column)"
                [class.app-datatable__cell--end]="column.align === 'end' || isNumericColumn(column)"
              >
                {{ column.header }}
              </th>
              <td
                mat-cell
                [class.app-money]="isMoneyColumn(column)"
                [class.app-order-reference]="isReferenceColumn(column, row)"
                [class.app-reference--muted]="isIdFallback(column, row)"
                *matCellDef="let row"
                [class.app-datatable__cell--end]="column.align === 'end' || isNumericColumn(column)"
              >
                @if (column.cellOwnsReference ? null : column.reference?.(row); as reference) {
                  <app-entity-link
                    [type]="reference.type"
                    [id]="reference.id"
                    [name]="referenceName(column, row)"
                  >
                    @if (cellTemplate(column); as template) {
                      <ng-container
                        [ngTemplateOutlet]="template"
                        [ngTemplateOutletContext]="cellContext(row)"
                      />
                    } @else {
                      {{ value(row, column) }}
                    }
                  </app-entity-link>
                } @else {
                  @if (cellTemplate(column); as template) {
                    <ng-container
                      [ngTemplateOutlet]="template"
                      [ngTemplateOutletContext]="cellContext(row)"
                    />
                  } @else {
                    {{ value(row, column) }}
                  }
                }
              </td>
            </ng-container>
          }

          <tr mat-header-row *matHeaderRowDef="columnKeys()"></tr>
          <tr
            mat-row
            *matRowDef="let row; let i = index; columns: columnKeys()"
            [class]="rowClassFor(row)"
            [style.--app-stagger-index]="staggerIndex(i)"
            [class.app-datatable__row--clickable]="!!rowCommands(row)"
            [attr.tabindex]="rowCommands(row) ? 0 : null"
            [attr.role]="rowCommands(row) ? 'link' : null"
            (click)="onRowActivate($event, row)"
            (keydown.enter)="onRowActivate($event, row)"
          ></tr>
        </table>

        <!-- Below Tagus's mobile breakpoint the rows collapse into stacked
             cards (global .tagus-table-cards styles in styles/_tables.scss). -->
        <div class="tagus-table-cards" [class.app-stagger-in]="staggerIn()">
          @for (row of items(); track trackRow($index, row)) {
            <article
              class="tagus-table-card"
              [class]="'tagus-table-card ' + rowClassFor(row)"
              [style.--app-stagger-index]="staggerIndex($index)"
              [class.app-datatable__row--clickable]="!!rowCommands(row)"
              [attr.tabindex]="rowCommands(row) ? 0 : null"
              [attr.role]="rowCommands(row) ? 'link' : null"
              (click)="onRowActivate($event, row)"
              (keydown.enter)="onRowActivate($event, row)"
            >
              @for (column of visibleColumns(); track column.key) {
                <div>
                  <span class="tagus-table-card-label">{{ column.header }}</span>
                  <span
                    [attr.data-column]="column.key"
                    class="tagus-table-card-value"
                    [class.app-money]="isMoneyColumn(column)"
                    [class.app-order-reference]="isReferenceColumn(column, row)"
                    [class.app-reference--muted]="isIdFallback(column, row)"
                  >
                    @if (column.cellOwnsReference ? null : column.reference?.(row); as reference) {
                      <app-entity-link
                        [type]="reference.type"
                        [id]="reference.id"
                        [name]="referenceName(column, row)"
                      >
                        @if (cellTemplate(column); as template) {
                          <ng-container
                            [ngTemplateOutlet]="template"
                            [ngTemplateOutletContext]="cellContext(row)"
                          />
                        } @else {
                          {{ value(row, column) }}
                        }
                      </app-entity-link>
                    } @else {
                      @if (cellTemplate(column); as template) {
                        <ng-container
                          [ngTemplateOutlet]="template"
                          [ngTemplateOutletContext]="cellContext(row)"
                        />
                      } @else {
                        {{ value(row, column) }}
                      }
                    }
                  </span>
                </div>
              }
            </article>
          }
        </div>

        @if (hasPager()) {
          <app-paginator
            [data]="data()"
            [pageSizeOptions]="pageSizeOptions()"
            (pageChange)="pageChange.emit($event)"
          />
        }
      </div>
    </ng-template>
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
      max-width: 100%;
      min-width: 0;
    }

    /*
     * Horizontal scroll container at EVERY width. Tagus only scoped this to
     * its media queries (<1400px); on wide viewports a nowrap table with many
     * columns overflowed the card and the page itself. Keeping it at all
     * widths preserves Tagus's in-card scrolling behavior everywhere.
     */
    .tagus-mat-table {
      width: 100%;
      max-width: 100%;
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
    }

    .tagus-mat-table--compact th,
    .tagus-mat-table--compact td {
      padding-inline: 12px !important;
    }

    table[mat-table] {
      width: 100%;
    }

    /*
     * mat-table renders its own <thead>/<tbody>/<tfoot>, so the global
     * \`.app-stagger-in > *\` rule (styles/_motion.scss) would fade the three
     * sections as blocks rather than the rows. Neutralise it on the table's
     * direct children and re-apply the same keyframe per data row, keyed on
     * the same inline \`--app-stagger-index\` the mobile cards use. The global
     * prefers-reduced-motion guard zeroes these durations too.
     */
    table.app-stagger-in > * {
      animation: none;
    }

    table.app-stagger-in tr[mat-row] {
      animation: app-fade-rise var(--app-motion-duration) var(--app-motion-ease) both;
      animation-delay: calc(var(--app-stagger-index, 0) * var(--app-motion-stagger-step));
    }

    .tagus-table-cards {
      display: none;
    }

    /* Only a row that resolves to somewhere (its own self-referencing
       column, permission-checked the same way app-entity-link checks it)
       gets the pointer/hover treatment — a row with no detail destination
       stays inert, same as before.

       The resting hover tint for *every* row lives in _motion.scss; here a
       linked row gets a quiet surface step. Keyboard focus keeps a clear
       outline independently of hover. */
    tr[mat-row].app-datatable__row--clickable,
    .tagus-table-card.app-datatable__row--clickable {
      cursor: pointer;
      transition: background-color var(--app-motion-duration) var(--app-motion-ease);
    }
    tr[mat-row].app-datatable__row--clickable:hover,
    tr[mat-row].app-datatable__row--clickable:focus-visible,
    .tagus-table-card.app-datatable__row--clickable:hover,
    .tagus-table-card.app-datatable__row--clickable:focus-visible {
      background-color: var(--appNeutralSoftColor);
      outline: none;
    }

    tr[mat-row].app-datatable__row--clickable:focus-visible,
    .tagus-table-card.app-datatable__row--clickable:focus-visible {
      outline: 2px solid var(--appFocusRingColor);
      outline-offset: -2px;
    }

    @media (max-width: 767px) {
      table[mat-table] {
        display: none;
      }

      .tagus-table-cards {
        display: grid;
        padding: 15px;
      }
    }
  `,
})
export class DataTableComponent<T extends object> {
  private readonly router = inject(Router);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly i18n = inject(TranslateService, { optional: true }) ? inject(I18nService) : null;

  readonly showPaginator = input(true);
  readonly columns = input.required<readonly DataTableColumn<T>[]>();
  readonly data = input<Paginated<T> | null>(null);
  /**
   * A complete, unpaginated row set — the line items, payments, events or
   * notes a show resource embeds in full. Renders the same Tagus chrome,
   * mobile card collapse and entity links as a paged list, without a pager.
   * Mutually exclusive with `data`; never hand a partial API page here.
   */
  readonly rows = input<readonly T[] | null>(null);
  readonly pageSizeOptions = input<readonly number[]>([10, 25, 50]);
  /** Reduces horizontal cell padding for dense, wide result sets. */
  readonly compact = input(false);
  /** Accessible name for the table; screen readers announce it on focus. */
  readonly tableLabel = input<string>('');
  /**
   * Optional per-row class (e.g. a divergent/negative highlight), applied to
   * the table row and its stacked mobile card alike.
   */
  readonly rowClass = input<((row: T) => string | null | undefined) | null>(null);
  /** Column keys rendered with a `mat-sort-header` (server-side sorting). */
  readonly sortableColumns = input<readonly string[]>([]);
  /** Current sort state, restored from the URL query by the host list page. */
  readonly sort = input<DataTableSort | null>(null);
  readonly pageChange = output<DataTablePageEvent>();
  /**
   * Emits the chosen sort, or `null` when the user cleared it (a third click
   * on the header arrow). The host reflects it into its list query.
   */
  readonly sortChange = output<DataTableSort | null>();
  readonly cellTemplates = contentChildren(DataTableCellDirective);
  private readonly titleSlots = contentChildren(DataTableTitleDirective);
  private readonly actionSlots = contentChildren(DataTableActionsDirective);

  readonly items = computed(() => this.rows() ?? this.data()?.items ?? []);
  readonly hasPager = computed(
    () => this.showPaginator() && this.rows() === null && this.data() !== null,
  );
  readonly visibleColumns = computed<readonly DataTableColumn<T>[]>(() => {
    const columns = this.columns();
    if (columns.some((column) => column.key === 'id')) {
      return columns;
    }

    const hasId = this.items().some((row) => {
      const id = readProperty(row, 'id');
      return typeof id === 'number' || (typeof id === 'string' && id.trim() !== '');
    });
    if (!hasId) {
      return columns;
    }

    this.i18n?.catalogueVersion();
    return [
      { key: 'id', header: this.i18n?.instant('table.columns.id') ?? 'ID', align: 'end' },
      ...columns,
    ];
  });
  readonly columnKeys = computed(() => this.visibleColumns().map((column) => column.key));
  readonly cellTemplatesByKey = computed(
    () =>
      new Map(
        this.cellTemplates().map((cellTemplate) => [
          cellTemplate.columnKey(),
          cellTemplate.template,
        ]),
      ),
  );
  readonly hasHeader = computed(
    () => this.titleSlots().length > 0 || this.actionSlots().length > 0,
  );

  private readonly destroyRef = inject(DestroyRef);
  /**
   * True for the one window in which the rows first go from absent to
   * present, so `.app-stagger-in` fade-rises them in sequence exactly once.
   * Refetches, sorts and filters replace rows that are already visible and
   * must stay stable, so the flag never re-arms (styles/_motion.scss).
   */
  readonly staggerIn = signal(false);
  private staggerArmed = false;
  private staggerTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => this.clearStaggerTimer());

    // Signal-driven, so it needs no zone: the write inside the timer marks
    // the view dirty by itself and the class comes off on the next tick.
    effect(() => {
      const populated = this.items().length > 0;
      untracked(() => {
        if (!populated || this.staggerArmed) {
          return;
        }

        this.staggerArmed = true;
        this.staggerIn.set(true);
        this.staggerTimer = setTimeout(() => {
          this.staggerTimer = null;
          this.staggerIn.set(false);
        }, STAGGER_SETTLE_MS);
      });
    });
  }

  /** Per-row delay step, capped so long pages settle as fast as short ones. */
  staggerIndex(index: number): number {
    return Math.min(index, STAGGER_INDEX_CAP);
  }

  private clearStaggerTimer(): void {
    if (this.staggerTimer !== null) {
      clearTimeout(this.staggerTimer);
      this.staggerTimer = null;
    }
  }

  /**
   * Whole-row navigation, derived rather than configured: a row is clickable
   * exactly when one of its own columns already declares a *self*-reference
   * (`reference(row).id === row.id`) — the same convention the identity
   * column uses to drive `app-entity-link` (see tenant-admin/tax/product/
   * category/brand/tenant-branch/tenant-role/user list columns). A foreign
   * reference (e.g. a product row's brand column) is never picked, and a row
   * with no self-reference at all resolves to `null` and stays inert — no
   * per-page wiring, no guessed routes for tables that have no detail page.
   * Permission-gated through the identical check `app-entity-link` uses, so
   * a row a reader cannot open never invites a click in the first place.
   */
  rowCommands(row: T): (string | number)[] | null {
    const ownId = readProperty(row, 'id');
    if (typeof ownId !== 'number') {
      return null;
    }

    for (const column of this.columns()) {
      const reference = column.reference?.(row);
      if (!reference || reference.id !== ownId) {
        continue;
      }

      const destination = ENTITY_DESTINATIONS[reference.type];
      if (!this.permissions.has(this.session.tenantAdmin()?.role, destination.permission)) {
        continue;
      }

      const commands = entityCommands(reference.type, reference.id);
      if (commands) {
        return commands;
      }
    }

    return null;
  }

  onRowActivate(event: Event, row: T): void {
    if (event.target instanceof Element && event.target.closest(INTERACTIVE_SELECTOR)) {
      return;
    }

    // Selecting text inside a cell to copy an id or an email must not also
    // navigate away from the list.
    if (!document.getSelection()?.isCollapsed) {
      return;
    }

    const commands = this.rowCommands(row);
    if (!commands) {
      return;
    }

    // Ctrl/Cmd-click opens the record in a new tab, as on any other link.
    if (event instanceof MouseEvent && (event.ctrlKey || event.metaKey)) {
      const url = this.router.serializeUrl(this.router.createUrlTree(commands));
      window.open(url, '_blank', 'noopener');
      event.preventDefault();
      return;
    }

    event.preventDefault();
    void this.router.navigate(commands);
  }

  onSort(sort: Sort): void {
    if (!sort.direction) {
      this.sortChange.emit(null);
      return;
    }

    this.sortChange.emit({ field: sort.active, direction: sort.direction });
  }

  /** Presentation roles shared by the existing desktop and mobile columns. */
  readonly isMoneyColumn = (column: DataTableColumn<T>): boolean => {
    return /^(?:amount|price|balance|revenue|net_revenue|gross_sales|cost_total|paid_total|refunded_total|pending_total|average_order_value|subtotal|(?:\w+_)?(?:amount|price|balance)|(?:grand|line|tax|shipping|discount)_total)$/.test(
      column.key,
    );
  };

  readonly isReferenceColumn = (column: DataTableColumn<T>, row: T): boolean => {
    // A resolved entity name uses the UI font even when its column is an *_id.
    const name = column.referenceName?.(row)?.trim();
    if (name && !/^#\S+$/.test(name)) return false;
    return (
      !!column.reference ||
      /^(?:id|sku|variant_sku|\w+_id|(?:order|invoice|settlement|payout|return|refund|tracking)_number|(?:transaction|transfer)_reference)$/.test(
        column.key,
      )
    );
  };

  readonly isIdFallback = (column: DataTableColumn<T>, row: T): boolean => {
    return /^#\d+$/.test(String(this.value(row, column)).trim());
  };

  readonly isNumericColumn = (column: DataTableColumn<T>): boolean =>
    this.isMoneyColumn(column) ||
    /(?:^|_)(?:count|quantity|qty|stock|units|rate|percentage|total_orders|total_customers)$/.test(
      column.key,
    );

  readonly referenceName = (column: DataTableColumn<T>, row: T): string | null | undefined => {
    if (column.referenceName) return column.referenceName(row) ?? null;
    if (this.cellTemplate(column)) return undefined;
    const reference = column.reference?.(row);
    const value = String(this.value(row, column)).trim();
    return reference?.id != null &&
      (!value || value === String(reference.id) || value === `#${reference.id}`)
      ? null
      : undefined;
  };

  isSortable(column: DataTableColumn<T>): boolean {
    return this.sortableColumns().includes(column.key);
  }

  matSortDirection(): SortDirection {
    return this.sort()?.direction ?? '';
  }

  value(row: T, column: DataTableColumn<T>): string | number {
    const rawValue = column.cell ? column.cell(row) : readProperty(row, column.key);
    return rawValue ?? '';
  }

  cellTemplate(column: DataTableColumn<T>): TemplateRef<DataTableCellContext> | null {
    return this.cellTemplatesByKey().get(column.key) ?? null;
  }

  cellContext(row: T): DataTableCellContext<T> {
    return { $implicit: row, row };
  }

  rowClassFor(row: T): string {
    return this.rowClass()?.(row) ?? '';
  }

  trackRow(index: number, row: T): unknown {
    return readProperty(row, 'id') ?? index;
  }
}

function readProperty<T extends object>(row: T, key: string): string | number | null | undefined {
  const value = (row as Record<string, unknown>)[key];
  return typeof value === 'string' || typeof value === 'number' ? value : undefined;
}
