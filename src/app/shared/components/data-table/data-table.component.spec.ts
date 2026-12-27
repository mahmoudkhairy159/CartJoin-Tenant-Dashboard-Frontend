import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Sort } from '@angular/material/sort';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router, provideRouter } from '@angular/router';

import { TranslateService, provideTranslateService } from '@ngx-translate/core';
import { I18nService } from '@core/i18n/i18n.service';
import { Paginated } from '@core/models/paginated.model';
import { PaginatorComponent } from '@shared/components/paginator/paginator.component';
import { signInWith } from '../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../testing/translate.stub';
import { DataTableCellDirective } from './data-table-cell.directive';
import {
  DataTableActionsDirective,
  DataTableColumn,
  DataTableComponent,
  DataTableSort,
  DataTableTitleDirective,
} from './data-table.component';

interface Row {
  id: number;
  name: string;
  email: string;
}

/**
 * A click whose `target` is `element`. Built by hand rather than dispatched,
 * so the row handler can be exercised without a real `RouterLink` navigating
 * out from under the fixture.
 */
function clickOn(element: Element): MouseEvent {
  const event = new MouseEvent('click', { bubbles: true });
  Object.defineProperty(event, 'target', { value: element });
  return event;
}

describe('DataTableComponent', () => {
  let fixture: ComponentFixture<DataTableComponent<Row>>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DataTableComponent, DataTableHostComponent],
      providers: [provideNoopAnimations(), provideTranslateService()],
    }).compileComponents();

    const translator = TestBed.inject(TranslateService);
    translator.setTranslation('en', { table: { columns: { id: 'ID' } } });
    translator.setTranslation('ar', { table: { columns: { id: 'المعرّف' } } });
    fixture = TestBed.createComponent(DataTableComponent<Row>);
    fixture.componentRef.setInput('columns', columns);
    fixture.componentRef.setInput('data', page);
    fixture.detectChanges();
  });

  it('uses quiet reference typography for unresolved ids on desktop and mobile', () => {
    fixture.componentRef.setInput('columns', [
      { key: 'variant_id', header: 'Variant', cell: () => '#42' },
    ]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('td.mat-column-variant_id').classList).toContain(
      'app-reference--muted',
    );
    expect(fixture.nativeElement.querySelector('[data-column=variant_id]').classList).toContain(
      'app-reference--muted',
    );
    expect(fixture.nativeElement.querySelector('td.mat-column-variant_id').classList).toContain(
      'app-order-reference',
    );
  });

  it('renders configured columns and row values', () => {
    const text = textContent();

    expect(text).toContain('Name');
    expect(text).toContain('Email');
    expect(text).toContain('Platform Admin');
    expect(text).toContain('admin@example.com');
  });

  it('shows a record ID in desktop and mobile views when the caller omits the column', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('th.mat-column-id')?.textContent?.trim()).toBe('ID');
    expect(host.querySelector('td.mat-column-id')?.textContent?.trim()).toBe('1');
    expect(host.querySelector('.tagus-table-card')?.textContent).toContain('ID');

    TestBed.inject(I18nService).use('ar');
    fixture.detectChanges();
    expect(host.querySelector('th.mat-column-id')?.textContent?.trim()).toBe('المعرّف');
    expect(host.querySelector('.tagus-table-card')?.textContent).toContain('المعرّف');
    TestBed.inject(I18nService).use('en');
  });

  it('keeps identifier-free summary rows free of an empty ID column', () => {
    fixture.componentRef.setInput('rows', [{ name: 'Total', email: '' }]);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('th.mat-column-id')).toBeNull();
  });

  it('applies the rowClass callback to the table row and its mobile card', () => {
    fixture.componentRef.setInput('rowClass', (row: Row) => (row.id === 1 ? 'is-flagged' : null));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('tr.mat-mdc-row.is-flagged')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.tagus-table-card.is-flagged')).not.toBeNull();
  });

  it('right-aligns columns declared with align=end, header and cells alike', () => {
    fixture.componentRef.setInput('columns', [
      { key: 'id', header: 'ID', align: 'end' as const },
      ...columns,
    ]);
    fixture.detectChanges();

    const header = fixture.nativeElement.querySelector('th.mat-column-id');
    const cell = fixture.nativeElement.querySelector('td.mat-column-id');
    expect(header.classList).toContain('app-datatable__cell--end');
    expect(cell.classList).toContain('app-datatable__cell--end');
  });

  it('keeps monetary and document reference roles consistent on desktop and mobile', () => {
    fixture.componentRef.setInput('columns', [
      { key: 'grand_total', header: 'Total', cell: () => '100.25' },
      { key: 'order_number', header: 'Order', cell: () => 'ORD-12' },
      { key: 'count', header: 'Count', cell: () => 12, align: 'end' },
    ]);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('th.mat-column-grand_total.app-datatable__cell--end')).not.toBeNull();
    expect(host.querySelector('td.mat-column-grand_total.app-money')?.textContent).toContain(
      '100.25',
    );
    expect(host.querySelector('td.mat-column-order_number.app-order-reference')).not.toBeNull();
    expect(host.querySelector('td.mat-column-count.app-money')).toBeNull();
    expect(host.querySelector('.tagus-table-card-value.app-money')?.textContent).toContain(
      '100.25',
    );
    expect(
      host.querySelector('[data-column=order_number].app-order-reference')?.textContent,
    ).toContain('ORD-12');
  });

  it('uses compact cell spacing without sticky column overlays when requested', () => {
    fixture.componentRef.setInput('compact', true);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.tagus-mat-table--compact')).not.toBeNull();
    expect(
      fixture.nativeElement.querySelector('th.mat-mdc-table-sticky, td.mat-mdc-table-sticky'),
    ).toBeNull();
  });

  it('names the table for screen readers and scopes its header cells', () => {
    fixture.componentRef.setInput('tableLabel', 'Administrators');
    fixture.detectChanges();

    const table = fixture.nativeElement.querySelector('table[mat-table]');
    expect(table.getAttribute('aria-label')).toBe('Administrators');
    const headers = table.querySelectorAll('th[mat-header-cell]');
    expect(headers.length).toBeGreaterThan(0);
    headers.forEach((header: Element) => expect(header.getAttribute('scope')).toBe('col'));
  });

  it('renders the Tagus table chrome without its own card when nothing is projected', () => {
    expect(fixture.nativeElement.querySelector('.tagus-mat-table table[mat-table]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('mat-card')).toBeNull();
    expect(fixture.nativeElement.querySelector('mat-card-header')).toBeNull();
  });

  it('renders the projected header title and actions inside the Tagus card header', () => {
    const hostFixture = TestBed.createComponent(DataTableHostComponent);
    hostFixture.detectChanges();

    expect(hostFixture.nativeElement.querySelector('mat-card.tagus-card')).not.toBeNull();
    const header = hostFixture.nativeElement.querySelector('mat-card-header');
    expect(header).not.toBeNull();
    expect(header.textContent).toContain('Host table title');
    expect(header.textContent).toContain('Export');
    expect(
      hostFixture.nativeElement.querySelector('.tagus-mat-table table[mat-table]'),
    ).not.toBeNull();
  });

  it('re-emits server-side page and page-size changes from the shared paginator', () => {
    const events: { page: number; per_page: number }[] = [];
    fixture.componentInstance.pageChange.subscribe((event) => events.push(event));

    const paginator = fixture.debugElement.query(By.directive(PaginatorComponent))
      .componentInstance as PaginatorComponent<Row>;
    paginator.onPage({ pageIndex: 1, pageSize: 25, length: 50 });

    expect(events).toEqual([{ page: 2, per_page: 25 }]);
  });

  it('renders an unpaginated row set without a pager when `rows` is supplied', () => {
    fixture.componentRef.setInput('data', null);
    fixture.componentRef.setInput('rows', [
      { id: 7, name: 'Line one', email: 'one@example.com' },
      { id: 8, name: 'Line two', email: 'two@example.com' },
    ]);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('tr[mat-row]').length).toBe(2);
    expect(fixture.nativeElement.querySelectorAll('.tagus-table-card').length).toBe(2);
    expect(fixture.debugElement.query(By.directive(PaginatorComponent))).toBeNull();
    expect(textContent()).toContain('Line two');
  });

  it('renders a stacked-card layout for the mobile breakpoint', () => {
    const cards = fixture.nativeElement.querySelectorAll('.tagus-table-card');

    expect(cards.length).toBe(1);
    expect(cards[0].textContent).toContain('Platform Admin');
    expect(cards[0].textContent).toContain('admin@example.com');
  });

  it('renders custom markup for a templated column', () => {
    const hostFixture = TestBed.createComponent(DataTableHostComponent);
    hostFixture.detectChanges();

    const customCells = hostFixture.nativeElement.querySelectorAll('.custom-name');

    expect(customCells.length).toBe(2);
    expect(customCells[0].textContent).toContain('Profile: Platform Admin');
  });

  it('keeps rendering text cell values for non-templated columns', () => {
    const hostFixture = TestBed.createComponent(DataTableHostComponent);
    hostFixture.detectChanges();

    expect(hostFixture.nativeElement.textContent).toContain('Email: admin@example.com');
  });

  it('renders templated and text cells in the stacked-card layout', () => {
    const hostFixture = TestBed.createComponent(DataTableHostComponent);
    hostFixture.detectChanges();

    const card = hostFixture.nativeElement.querySelector('.tagus-table-card');

    expect(card.querySelector('.custom-name')?.textContent).toContain('Profile: Platform Admin');
    expect(card.textContent).toContain('Email: admin@example.com');
  });

  it('renders sort headers only for the declared sortable columns', () => {
    fixture.componentRef.setInput('sortableColumns', ['name']);
    fixture.detectChanges();

    const headers = Array.from(fixture.nativeElement.querySelectorAll('th')) as HTMLElement[];
    // Enabled sort headers expose their container as a button and show the
    // arrow; disabled ones render as plain column headers.
    const nameHeader = headers.find((th) => th.textContent?.includes('Name'));
    const emailHeader = headers.find((th) => th.textContent?.includes('Email'));

    expect(nameHeader?.querySelector('.mat-sort-header-container')?.getAttribute('role')).toBe(
      'button',
    );
    expect(
      nameHeader
        ?.querySelector('.mat-sort-header-container')
        ?.querySelector('.mat-sort-header-arrow'),
    ).not.toBeNull();
    expect(
      emailHeader?.querySelector('.mat-sort-header-container')?.getAttribute('role'),
    ).toBeNull();
    expect(
      emailHeader
        ?.querySelector('.mat-sort-header-container')
        ?.querySelector('.mat-sort-header-arrow'),
    ).toBeNull();
  });

  it('maps Material sort events to server-side sort state, emitting null when cleared', () => {
    const events: (DataTableSort | null)[] = [];
    fixture.componentInstance.sortChange.subscribe((event) => events.push(event));

    fixture.componentInstance.onSort({ active: 'name', direction: 'asc' } as Sort);
    fixture.componentInstance.onSort({ active: 'name', direction: 'desc' } as Sort);
    fixture.componentInstance.onSort({ active: 'name', direction: '' } as Sort);

    expect(events).toEqual([
      { field: 'name', direction: 'asc' },
      { field: 'name', direction: 'desc' },
      null,
    ]);
  });

  it('reflects the sort input as the active Material sort', () => {
    fixture.componentRef.setInput('sortableColumns', ['name']);
    fixture.componentRef.setInput('sort', { field: 'name', direction: 'desc' });
    fixture.detectChanges();

    expect(fixture.componentInstance.matSortDirection()).toBe('desc');
  });

  it('staggers rows in on the first populated render only, never on a later data emission', () => {
    vi.useFakeTimers();
    try {
      const staggered = TestBed.createComponent(DataTableComponent<Row>);
      staggered.componentRef.setInput('columns', columns);
      staggered.componentRef.setInput('data', null);
      staggered.detectChanges();

      const table = () => staggered.nativeElement.querySelector('table[mat-table]');
      const cards = () => staggered.nativeElement.querySelector('.tagus-table-cards');
      expect(table().classList).not.toContain('app-stagger-in');

      staggered.componentRef.setInput('data', page);
      staggered.detectChanges();

      expect(table().classList).toContain('app-stagger-in');
      expect(cards().classList).toContain('app-stagger-in');
      expect(
        staggered.nativeElement
          .querySelector('tr[mat-row]')
          .style.getPropertyValue('--app-stagger-index'),
      ).toBe('0');

      vi.advanceTimersByTime(700);
      staggered.detectChanges();
      expect(table().classList).not.toContain('app-stagger-in');

      staggered.componentRef.setInput('data', {
        ...page,
        items: [{ id: 2, name: 'Second Page', email: 'second@example.com' }],
      });
      staggered.detectChanges();

      expect(staggered.nativeElement.textContent).toContain('Second Page');
      expect(table().classList).not.toContain('app-stagger-in');
      expect(cards().classList).not.toContain('app-stagger-in');
    } finally {
      vi.useRealTimers();
    }
  });

  /**
   * A column that declares `reference` has its cell — templated or not —
   * wrapped in `app-entity-link`, which renders the `<a routerLink>`. The
   * anchor therefore belongs to the *table*, not to the feature's cell
   * template, in both the desktop `<td>` and the mobile card outlet.
   */
  describe('referenced columns', () => {
    beforeEach(async () => {
      TestBed.resetTestingModule();
      await TestBed.configureTestingModule({
        imports: [ReferencedCellHostComponent],
        providers: [provideNoopAnimations(), provideRouter([]), provideTranslateStub()],
      }).compileComponents();
      signInWith(['tenant-admins.show']);
    });

    it('emits exactly one anchor per referenced cell, in both layouts', () => {
      const hostFixture = TestBed.createComponent(ReferencedCellHostComponent);
      hostFixture.detectChanges();
      const host = hostFixture.nativeElement as HTMLElement;

      for (const scope of ['td.mat-column-name', '.tagus-table-card']) {
        const cell = host.querySelector(scope);
        expect(cell, scope).not.toBeNull();
        const anchor = cell!.querySelector('a');
        expect(anchor, scope).not.toBeNull();
        expect(anchor!.getAttribute('href'), scope).toBe('/tenant-admins/1');
        // The projected template renders *inside* that anchor.
        expect(anchor!.querySelector('.referenced-name')?.textContent).toContain('Platform Admin');
        // …and must not add one of its own.
        expect(anchor!.querySelector('a'), scope).toBeNull();
      }
    });

    it('drops the anchor entirely when the reference id is null', () => {
      const hostFixture = TestBed.createComponent(ReferencedCellHostComponent);
      hostFixture.componentInstance.referenceId = null;
      hostFixture.detectChanges();
      const cell = (hostFixture.nativeElement as HTMLElement).querySelector('td.mat-column-name');

      expect(cell!.querySelector('a')).toBeNull();
      // The content survives — a missing target must not blank the cell.
      expect(cell!.textContent).toContain('Platform Admin');
    });

    /**
     * A row whose own reference column resolves becomes clickable. Two ways
     * that used to misfire: clicking an inline `app-entity-link` navigated
     * twice (once from the anchor, once from the row), and selecting text in
     * a cell to copy an id navigated away mid-selection.
     */
    it('yields the row click to an inline entity link and to a text selection', () => {
      const hostFixture = TestBed.createComponent(ReferencedCellHostComponent);
      hostFixture.detectChanges();
      const host = hostFixture.nativeElement as HTMLElement;
      const table = hostFixture.debugElement.query(By.directive(DataTableComponent))
        .componentInstance as DataTableComponent<{ id: number; name: string }>;
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      const row = { id: 1, name: 'Platform Admin' };

      expect((host.querySelector('tr[mat-row]') as HTMLElement).classList).toContain(
        'app-datatable__row--clickable',
      );

      // A plain cell navigates.
      const plainCell = host.querySelector('td.mat-column-id') as HTMLElement;
      table.onRowActivate(clickOn(plainCell), row);
      expect(navigate).toHaveBeenCalledTimes(1);

      // The entity link owns its own navigation — the row must not add a second.
      const link = host.querySelector('app-entity-link') as HTMLElement;
      table.onRowActivate(clickOn(link), row);
      expect(navigate).toHaveBeenCalledTimes(1);

      // A live (non-collapsed) selection means the operator is copying an id,
      // not asking to leave the list.
      vi.spyOn(document, 'getSelection').mockReturnValue({
        isCollapsed: false,
      } as unknown as Selection);
      table.onRowActivate(clickOn(plainCell), row);
      expect(navigate).toHaveBeenCalledTimes(1);
    });
  });
});

/**
 * Repo-wide regression guard for the contract above.
 *
 * `DataTableComponent` wraps a referenced column's cell in an anchor, so a cell
 * template that also emits one produces `<a><a>` — invalid HTML, and forbidden
 * by CLAUDE.md's "never nest anchors" rule. Orders, Payments and Refunds all
 * shipped with it; this scan is what stops the fourth one.
 *
 * Uses the same `import.meta.glob` raw-source trick as the i18n catalogue spec.
 */
describe('data-table cell templates', () => {
  const sources = import.meta.glob(['/src/**/*.ts', '/src/**/*.html'], {
    query: '?raw',
    import: 'default',
    eager: true,
  }) as Record<string, string>;

  const KEY_PATTERN = /\bkey:\s*'([^']+)'/;

  /** `src/app/features/<name>/…` — keys like `name` recur across features. */
  function featureOf(path: string): string {
    const parts = path.split('/');
    const index = parts.indexOf('features');
    return index >= 0 ? (parts[index + 1] ?? path) : parts.slice(0, -1).join('/');
  }

  /**
   * The object literal enclosing `index`, brace-balanced.
   *
   * A `reference:` must be paired with the `key:` of *its own* column, and a
   * fixed character window cannot do that: a column that declares `reference:`
   * last reads the next column's `key:` instead, which is how this guard came
   * to report fifteen cells that were never referenced at all.
   */
  function enclosingObject(source: string, index: number): string | null {
    let depth = 0;
    let start = -1;
    for (let i = index; i >= 0; i--) {
      const char = source[i];
      if (char === '}') depth++;
      else if (char === '{') {
        if (depth === 0) {
          start = i;
          break;
        }
        depth--;
      }
    }
    if (start < 0) return null;

    depth = 0;
    for (let i = start; i < source.length; i++) {
      const char = source[i];
      if (char === '{') depth++;
      else if (char === '}' && --depth === 0) return source.slice(start, i + 1);
    }
    return null;
  }

  /** Every `reference:` column in the repo, as `feature` → column keys. */
  function referencedColumns(): Map<string, Set<string>> {
    const referenced = new Map<string, Set<string>>();
    for (const [path, source] of Object.entries(sources)) {
      if (!path.endsWith('.ts') || path.endsWith('.spec.ts')) continue;
      for (const match of source.matchAll(/reference:\s*\(row\)\s*=>/g)) {
        const key = enclosingObject(source, match.index ?? 0)?.match(KEY_PATTERN);
        if (!key) continue;
        const feature = featureOf(path);
        referenced.set(feature, (referenced.get(feature) ?? new Set()).add(key[1]!));
      }
    }
    return referenced;
  }

  /**
   * The guard above passes vacuously if key resolution ever silently yields
   * nothing, so pin a column whose `reference:` is declared *after* its `key:`
   * — the shape the old fixed-window scan mis-read as the next column.
   */
  it('pairs a reference with its own column key', () => {
    const referenced = referencedColumns();

    expect(referenced.size).toBeGreaterThan(20);
    // `coupon-views.ts` declares `reference:` as the last member of the `id`
    // column, immediately above `{ key: 'code' … }`.
    expect([...(referenced.get('coupons') ?? [])].sort()).toEqual(['id', 'order_id', 'user_id']);
    expect(referenced.get('coupons')).not.toContain('code');
    expect(referenced.get('orders')).toContain('customer');
  });

  it('never nests an anchor inside a cell the table already wraps in one', () => {
    const referenced = referencedColumns();

    const nested: string[] = [];
    for (const [path, source] of Object.entries(sources)) {
      if (!path.endsWith('.html')) continue;
      const keys = referenced.get(featureOf(path));
      if (!keys) continue;
      for (const match of source.matchAll(
        /<ng-template\s+appDataTableCell="([^"]+)"[\s\S]*?<\/ng-template>/g,
      )) {
        if (!keys.has(match[1]!) || !/<a[\s>]/.test(match[0])) continue;
        nested.push(`${path} → appDataTableCell="${match[1]}"`);
      }
    }

    expect(nested).toEqual([]);
  });

  /**
   * A cell that links to the **editor** must be gated on the editor's own key.
   *
   * `createCrudRoutes` guards `:id/edit` with `permissions.update`, while the
   * list it is reached from only needs `permissions.show`. Five lists (the CMS
   * trio and both FAQ lists) have no detail route at all, so their name cell
   * links straight to `:id/edit` — and did so ungated, handing a read-only role
   * a link the route guard then refuses. That is the same dead-link class as a
   * destination declaring too weak a permission.
   *
   * The fix is `@if (canEdit())` with a plain-text `@else`, or an
   * `*appHasPermission`. This pins it so the sixth list does not repeat it.
   */
  /**
   * Lists whose *own* route already requires the editor's key, so the editor
   * can never be reachable-but-refused and a second gate would be dead
   * machinery. Each entry needs the route file to back it up.
   */
  const SINGLE_KEY_FEATURES = [
    // `/commission-rules` is guarded by `commission.manage` in `app.routes.ts`,
    // and `CommissionRuleController` puts that same key on every action, reads
    // included — so there is no read-only view of this list to protect.
    '/src/app/features/commissions/pages/commission-rule-list/commission-rule-list.component.html',
  ];

  it('gates a cell that links to the editor on the update permission', () => {
    const ungated: string[] = [];

    for (const [path, source] of Object.entries(sources)) {
      if (!path.endsWith('.html')) continue;
      if (SINGLE_KEY_FEATURES.includes(path)) continue;

      for (const match of source.matchAll(
        /<ng-template\s+appDataTableCell="[^"]+"[\s\S]*?<\/ng-template>/g,
      )) {
        const cell = match[0];
        // Only the headline cell matters; the row menu's Edit item is already
        // inside the menu, which the list gates as a whole.
        if (!/<a\s[^>]*\[routerLink\]="editLink\(/.test(cell)) continue;
        if (/canEdit\(\)|appHasPermission/.test(cell)) continue;
        ungated.push(path);
      }
    }

    expect(ungated).toEqual([]);
  });
});

const columns: readonly DataTableColumn<Row>[] = [
  { key: 'name', header: 'Name' },
  { key: 'email', header: 'Email' },
];

const page: Paginated<Row> = {
  items: [{ id: 1, name: 'Platform Admin', email: 'admin@example.com' }],
  pagination: { total: 1, per_page: 10, current_page: 1, last_page: 1, from: 1, to: 1 },
};

@Component({
  standalone: true,
  imports: [
    DataTableComponent,
    DataTableCellDirective,
    DataTableTitleDirective,
    DataTableActionsDirective,
  ],
  template: `
    <app-data-table [columns]="hostColumns" [data]="hostPage">
      <h2 appDataTableTitle>Host table title</h2>
      <button appDataTableActions type="button">Export</button>
      <ng-template appDataTableCell="name" let-row>
        <strong class="custom-name">Profile: {{ row.name }}</strong>
      </ng-template>
    </app-data-table>
  `,
})
class DataTableHostComponent {
  readonly hostColumns: readonly DataTableColumn<Row>[] = [
    { key: 'name', header: 'Name' },
    { key: 'email', header: 'Email', cell: (row) => `Email: ${row.email}` },
  ];
  readonly hostPage = page;
}

/**
 * A referenced column whose cell template is deliberately anchor-free — the
 * shape every feature must use, since the table supplies the anchor itself.
 */
@Component({
  standalone: true,
  imports: [DataTableComponent, DataTableCellDirective],
  template: `
    <app-data-table [columns]="hostColumns" [data]="hostPage">
      <ng-template appDataTableCell="name" let-row>
        <bdi class="referenced-name">{{ row.name }}</bdi>
      </ng-template>
    </app-data-table>
  `,
})
class ReferencedCellHostComponent {
  /** Mutated by a test before the first `detectChanges()` to cover a null target. */
  referenceId: number | null = 1;
  readonly hostPage = page;
  /** Stable identity — the closure reads `referenceId`, so the array never churns. */
  readonly hostColumns: readonly DataTableColumn<Row>[] = [
    {
      reference: () => ({ type: 'tenant-admin' as const, id: this.referenceId }),
      key: 'name',
      header: 'Name',
    },
  ];
}

function textContent(): string {
  return document.body.textContent ?? '';
}
