import { Component } from '@angular/core';
import { notifyDashboardLanguageChange } from '@cartjoin/dashboard-core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of } from 'rxjs';

import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import {
  EntitySelectQuery,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { provideTranslateStub } from '../../../../testing/translate.stub';
import {
  FilterBarComponent,
  FilterBarViewOptionsDirective,
  FilterDefinition,
} from './filter-bar.component';

describe('FilterBarComponent', () => {
  let fixture: ComponentFixture<FilterBarComponent>;
  let component: FilterBarComponent;
  let emitted: Record<string, string | number | undefined>[];

  beforeEach(async () => {
    vi.useFakeTimers();
    await TestBed.configureTestingModule({
      imports: [FilterBarComponent],
      providers: [provideNoopAnimations(), provideTranslateStub()],
    }).compileComponents();

    fixture = TestBed.createComponent(FilterBarComponent);
    component = fixture.componentInstance;
    emitted = [];
    component.queryChange.subscribe((query) => emitted.push(query));
    fixture.componentRef.setInput('filters', filters);
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('debounces search changes by 300 ms', () => {
    component.onSearch('admin');
    vi.advanceTimersByTime(299);
    expect(emitted).toEqual([]);

    vi.advanceTimersByTime(1);
    expect(emitted).toEqual([{ search: 'admin' }]);
  });

  it('includes the latest search in a filter snapshot before the debounce finishes', () => {
    fixture.componentRef.setInput('initialQuery', { search: 'previous', isActive: 1 });
    fixture.detectChanges();

    component.onSearch('  current  ');
    expect(component.currentQuery()).toEqual({ search: 'current', isActive: 1 });

    component.onSearch('');
    expect(component.currentQuery()).toEqual({ isActive: 1 });
    expect(emitted).toEqual([]);
  });

  it('discards a pending search and displays the applied search again when cancelled', () => {
    fixture.componentRef.setInput('initialQuery', { search: 'saved', isActive: 1 });
    fixture.detectChanges();
    const searchInput = fixture.nativeElement.querySelector(
      '.filter-bar__search-input',
    ) as HTMLInputElement;

    searchInput.value = 'pending';
    searchInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(searchInput.value).toBe('pending');

    component.cancelPendingSearch();
    fixture.detectChanges();
    vi.advanceTimersByTime(300);

    expect(searchInput.value).toBe('saved');
    expect(component.currentQuery()).toEqual({ search: 'saved', isActive: 1 });
    expect(emitted).toEqual([]);
  });

  it('renders the search control and hides the selects behind the filters popover', () => {
    const searchInput = fixture.nativeElement.querySelector('.filter-bar__search-input');
    expect(searchInput).not.toBeNull();
    expect(searchInput.getAttribute('placeholder')).toBe('filters.search');

    // The filter selects exist only while the popover is open; before that
    // the toolbar shows just the pill triggers and the search box.
    expect(fixture.nativeElement.querySelector('.tagus-form-group mat-select')).toBeNull();

    openFiltersPopover();
    const select = document.querySelector('.tagus-form-group mat-select') as HTMLElement | null;
    expect(select).not.toBeNull();
    const labelIds = select?.getAttribute('aria-labelledby')?.split(' ') ?? [];
    const labels = labelIds.map((id) => document.getElementById(id)?.textContent?.trim());
    expect(labels).toContain('Active');

    // mat-select renders its options in a second overlay container, outside
    // the popover — open it and read them from the document body.
    (document.querySelector('.mat-mdc-select-trigger') as HTMLElement | null)?.click();
    fixture.detectChanges();

    const options = Array.from(document.body.querySelectorAll('mat-option')).map((option) =>
      option.textContent?.trim(),
    );
    expect(options).toContain('filters.all');
    expect(options).toContain('Active');
  });

  it('renders optional sorting inside the filters popover and emits sort changes', () => {
    const sortChanges: unknown[] = [];
    component.sortChange.subscribe((sort) => sortChanges.push(sort));
    fixture.componentRef.setInput('filters', []);
    fixture.componentRef.setInput('sortDefinition', {
      fieldLabel: 'Sort by',
      directionLabel: 'Direction',
      noneLabel: 'Default order',
      ascendingLabel: 'Oldest first',
      descendingLabel: 'Newest first',
      options: [
        { value: 'id', label: 'ID' },
        { value: 'updated_at', label: 'Updated at' },
      ],
    });
    fixture.componentRef.setInput('sort', { field: 'id', direction: 'asc' });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.filter-bar__pill--filters')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="filter-sort-field"]')).toBeNull();

    openFiltersPopover();
    expect(document.querySelector('[data-testid="filter-sort-field"]')).not.toBeNull();
    expect(document.querySelector('[data-testid="filter-sort-direction"]')).not.toBeNull();

    component.onSortFieldChange('updated_at');
    component.onSortDirectionChange('desc');
    component.onSortFieldChange('');

    expect(sortChanges).toEqual([
      { field: 'updated_at', direction: 'asc' },
      { field: 'id', direction: 'desc' },
      null,
    ]);
  });

  it('keeps optional search help inside the search control without adding visible toolbar text', () => {
    fixture.componentRef.setInput('searchHint', 'tenants.filters.searchHint');
    fixture.detectChanges();

    const search = fixture.nativeElement.querySelector('.filter-bar__search') as HTMLElement;
    const input = fixture.nativeElement.querySelector(
      '.filter-bar__search-input',
    ) as HTMLInputElement;
    const helpIcon = fixture.nativeElement.querySelector(
      '.filter-bar__search-hint-icon',
    ) as HTMLElement;
    const helpText = fixture.nativeElement.querySelector('.filter-bar__search-hint') as HTMLElement;

    expect(search.classList.contains('has-hint')).toBe(true);
    expect(helpIcon.getAttribute('title')).toBe('tenants.filters.searchHint');
    // The icon is a hover affordance only — describedby is the accessible
    // path, so the icon must not add a second announcement or a tab stop.
    expect(helpIcon.getAttribute('aria-hidden')).toBe('true');
    expect(helpIcon.hasAttribute('tabindex')).toBe(false);
    expect(input.getAttribute('aria-describedby')).toBe(helpText.id);
    expect(helpText.textContent?.trim()).toBe('tenants.filters.searchHint');
  });

  /**
   * Invoices is the one list whose backend filter has no `search()` method.
   * The box must disappear rather than accept input the request builder drops.
   */
  it('removes the search control entirely when searchable is false', () => {
    fixture.componentRef.setInput('searchable', false);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.filter-bar__search')).toBeNull();
    expect(fixture.nativeElement.querySelector('.filter-bar__search-input')).toBeNull();
    expect(fixture.nativeElement.querySelector('[role="search"]')).toBeNull();
    // The popover filters are untouched — only search goes away.
    expect(fixture.nativeElement.querySelector('.filter-bar__pill')).not.toBeNull();
  });

  it('omits the search help entirely when no hint is provided', () => {
    expect(fixture.nativeElement.querySelector('.filter-bar__search-hint')).toBeNull();
    expect(
      (
        fixture.nativeElement.querySelector('.filter-bar__search-input') as HTMLInputElement
      ).getAttribute('aria-describedby'),
    ).toBeNull();
  });

  it('renders active filter chips below the search controls', () => {
    component.onFilterChange('isActive', 1);
    fixture.detectChanges();

    const chips = fixture.nativeElement.querySelector('.filter-bar__chips') as HTMLElement | null;
    expect(chips).not.toBeNull();
    expect(chips?.textContent).toContain('Active');
    expect(chips?.querySelector('.filter-bar__chip--clear')).not.toBeNull();
  });

  it('emits immediately when a filter changes', () => {
    component.onFilterChange('isActive', 0);

    expect(emitted).toEqual([{ isActive: 0 }]);
  });

  it('clears all query values', () => {
    component.onSearch('admin');
    vi.advanceTimersByTime(300);
    emitted = [];

    component.clearAll();

    expect(emitted).toEqual([{}]);
  });

  it('keeps the popover clear action visible but disabled until a query value is set', () => {
    openFiltersPopover();
    const clear = document.querySelector('.filter-bar__clear') as HTMLButtonElement | null;
    expect(clear).not.toBeNull();
    expect(clear?.disabled).toBe(true);

    component.onSearch('admin');
    vi.advanceTimersByTime(300);
    fixture.detectChanges();

    expect(clear?.disabled).toBe(false);
  });

  it('shows the active filter count badge on the filters trigger', () => {
    expect(fixture.nativeElement.querySelector('.filter-bar__count')).toBeNull();

    component.onFilterChange('isActive', 0);
    fixture.detectChanges();

    const badge = fixture.nativeElement.querySelector('.filter-bar__count');
    expect(badge?.textContent?.trim()).toBe('1');
  });

  it('renders dismissible chips for active search and filters', () => {
    component.onSearch('admin');
    vi.advanceTimersByTime(300);
    component.onFilterChange('isActive', 0);
    fixture.detectChanges();

    const chips = Array.from(
      fixture.nativeElement.querySelectorAll('.filter-bar__chip:not(.filter-bar__chip--clear)'),
    ) as HTMLButtonElement[];
    expect(chips.length).toBe(2);

    chips[0]?.click();
    fixture.detectChanges();
    expect(emitted.at(-1)).toEqual({ isActive: 0 });
  });

  it('does not count the visible search box as a popover filter', () => {
    component.onSearch('admin');
    vi.advanceTimersByTime(300);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.filter-bar__count')).toBeNull();
  });

  it('flips the filters pill chevron while the popover is open', async () => {
    const pill = fixture.nativeElement.querySelector(
      '.filter-bar__pill--filters',
    ) as HTMLButtonElement | null;
    expect(pill?.querySelector('.filter-bar__chevron')).not.toBeNull();
    expect(pill?.classList.contains('is-open')).toBe(false);

    openFiltersPopover();
    await fixture.whenStable();

    expect(pill?.classList.contains('is-open')).toBe(true);
  });

  it('omits the view options pill when no menu is projected', () => {
    expect(fixture.nativeElement.querySelector('.filter-bar__pill--view-options')).toBeNull();
  });

  it('syncs the toolbar when the URL-backed initial query changes', async () => {
    fixture.componentRef.setInput('initialQuery', { search: 'ops', isActive: 1 });
    fixture.detectChanges();

    const searchInput = fixture.nativeElement.querySelector(
      '.filter-bar__search-input',
    ) as HTMLInputElement;
    expect(searchInput.value).toBe('ops');

    openFiltersPopover();
    // The lazy menu creates its select on open. Let Material settle the initial value.
    await vi.runAllTimersAsync();
    await fixture.whenStable();
    const selected = document.querySelector('mat-select .mat-mdc-select-value-text');
    expect(selected?.textContent?.trim()).toBe('Active');
  });

  /**
   * The popover is a MatMenu attached to the CDK overlay on `document.body`,
   * outside the fixture element — click the pill trigger, then query the
   * document instead of the fixture.
   */
  function openFiltersPopover(): void {
    (
      fixture.nativeElement.querySelector('.filter-bar__pill--filters') as HTMLButtonElement | null
    )?.click();
    fixture.detectChanges();
  }
});

describe('FilterBarComponent view options slot', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FilterBarComponent, FilterBarViewOptionsDirective, MatMenuModule, ViewOptionsHost],
      providers: [provideNoopAnimations(), provideTranslateStub()],
    }).compileComponents();
  });

  it('renders the pill only when a menu is projected, and triggers it', () => {
    const host = TestBed.createComponent(ViewOptionsHost);
    host.detectChanges();

    // No `filters` bound and no popover pill; the projected slot is what
    // makes the View options pill appear.
    expect(host.nativeElement.querySelector('.filter-bar__pill--filters')).toBeNull();
    const pill = host.nativeElement.querySelector(
      '.filter-bar__pill--view-options',
    ) as HTMLButtonElement | null;
    expect(pill).not.toBeNull();

    pill?.click();
    host.detectChanges();

    expect(document.querySelector('[data-testid="view-option-item"]')).not.toBeNull();
  });
});

@Component({
  selector: 'app-view-options-host',
  standalone: true,
  imports: [FilterBarComponent, FilterBarViewOptionsDirective, MatMenuModule, MatButtonModule],
  template: `
    <app-filter-bar>
      <mat-menu filterBarViewOptions #viewMenu="matMenu">
        <button mat-menu-item type="button" data-testid="view-option-item">Density</button>
      </mat-menu>
    </app-filter-bar>
  `,
})
class ViewOptionsHost {}

describe('FilterBarComponent entity filters', () => {
  const acmeOption: DropdownOption = { id: 7, name: 'Acme Storefront', image_url: null };
  const globexOption: DropdownOption = { id: 9, name: 'Globex Market', image_url: null };
  const tenantOptions: readonly DropdownOption[] = [acmeOption, globexOption];

  let fixture: ComponentFixture<FilterBarComponent>;
  let component: FilterBarComponent;
  let emitted: Record<string, string | number | undefined>[];
  let sourceRequests: EntitySelectQuery[];

  /**
   * Cross-tenant lists need a remote, searchable picker for filters whose
   * option set is too large for a static select (the owning tenant on the
   * branch list, R-101). The definition carries an `EntitySelectSource` and
   * the query stays scalar — the picker emits the selected id.
   */
  beforeEach(async () => {
    vi.useFakeTimers();
    sourceRequests = [];
    const source: EntitySelectSource = (query) => {
      sourceRequests.push(query);
      return of(tenantPage(tenantOptions));
    };

    await TestBed.configureTestingModule({
      imports: [FilterBarComponent],
      providers: [provideNoopAnimations(), provideTranslateStub()],
    }).compileComponents();

    fixture = TestBed.createComponent(FilterBarComponent);
    component = fixture.componentInstance;
    emitted = [];
    component.queryChange.subscribe((query) => emitted.push(query));
    fixture.componentRef.setInput('filters', [
      { key: 'tenantId', label: 'Owning tenant', kind: 'entity', source },
      {
        key: 'isActive',
        label: 'Active',
        kind: 'select',
        options: [
          { label: 'Inactive', value: 0 },
          { label: 'Active', value: 1 },
        ],
      },
    ] satisfies readonly FilterDefinition[]);
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders a remote picker for entity filters beside a plain select for explicit select filters', () => {
    openFiltersPopover();

    const entity = document.querySelector('app-entity-select') as HTMLElement | null;
    expect(entity).not.toBeNull();
    expect(entity?.querySelector('.entity-select--compact')).not.toBeNull();
    // Field label lives on the filter bar (not inside entity-select) so the
    // compact 41px control can match the static selects without a floating label.
    expect(
      Array.from(document.querySelectorAll('.filter-bar__label')).some(
        (label) => label.textContent?.trim() === 'Owning tenant',
      ),
    ).toBe(true);
    expect(entity?.querySelector('mat-label')).toBeNull();
    expect(document.querySelector('.filter-bar__panel mat-select')).not.toBeNull();
  });

  it('queries the entity source as the operator types in the picker', () => {
    openFiltersPopover();

    const input = document.querySelector('app-entity-select input[matInput]') as HTMLInputElement;
    input.value = 'acme';
    input.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(300);
    fixture.detectChanges();

    expect(sourceRequests).toContainEqual({ search: 'acme', per_page: 20 });
  });

  it('emits the selected entity id as a scalar query value', () => {
    openFiltersPopover();

    selectEntityOption('Globex Market');

    expect(emitted.at(-1)).toEqual({ tenantId: 9 });
  });

  it('labels the entity chip with the selected option name, not its id', () => {
    openFiltersPopover();

    selectEntityOption('Acme Storefront');

    const chip = fixture.nativeElement.querySelector(
      '.filter-bar__chip:not(.filter-bar__chip--clear)',
    ) as HTMLElement | null;
    expect(chip?.textContent).toContain('Acme Storefront');
  });

  it('clears the entity filter when its chip is dismissed', () => {
    openFiltersPopover();

    selectEntityOption('Acme Storefront');

    (fixture.nativeElement.querySelector('.filter-bar__chip') as HTMLElement).click();
    fixture.detectChanges();

    expect(emitted.at(-1)).toEqual({});
  });

  it('resolves a URL-restored entity id to the option name for the chip', async () => {
    fixture.componentRef.setInput('initialQuery', { tenantId: 7 });
    fixture.detectChanges();
    openFiltersPopover();
    // The popover's projected bindings refresh on the scheduled zoneless tick,
    // not the opening pass — settle, then render the resolved chip.
    await fixture.whenStable();
    fixture.detectChanges();

    const chip = fixture.nativeElement.querySelector(
      '.filter-bar__chip:not(.filter-bar__chip--clear)',
    ) as HTMLElement | null;
    expect(chip?.textContent).toContain('Acme Storefront');
  });

  it('replaces the previous saved view’s chip and falls back to the current ID on a miss', async () => {
    fixture.componentRef.setInput('filters', [
      {
        key: 'brandId',
        label: 'Brand',
        kind: 'entity',
        source: () => of(tenantPage(tenantOptions)),
      },
    ] satisfies readonly FilterDefinition[]);
    const chip = () => (fixture.nativeElement as HTMLElement).querySelector('.filter-bar__chip');

    fixture.componentRef.setInput('initialQuery', { brandId: 7 });
    await settleChips();
    expect(chip()?.textContent).toContain('Acme Storefront');

    fixture.componentRef.setInput('initialQuery', { brandId: 9 });
    await settleChips();
    expect(chip()?.textContent).toContain('Globex Market');

    fixture.componentRef.setInput('initialQuery', { brandId: 12 });
    await settleChips();
    expect(chip()?.textContent).toContain('#12');
    expect(emitted).toEqual([]);
  });

  it('refreshes the entity name on a language change even if its source and ID stay the same', async () => {
    let name = 'Bags';
    fixture.componentRef.setInput('filters', [
      {
        key: 'categoryId',
        label: 'Category',
        kind: 'entity',
        source: () => of(tenantPage([{ id: 7, name }])),
      },
    ] satisfies readonly FilterDefinition[]);
    fixture.componentRef.setInput('initialQuery', { categoryId: 7 });
    await settleChips();
    expect(component.activeChips()[0]?.label).toContain('Bags');

    name = 'حقائب';
    notifyDashboardLanguageChange();
    await settleChips();
    expect(component.activeChips()[0]?.label).toContain('حقائب');
  });

  async function settleChips(): Promise<void> {
    await vi.runAllTimersAsync();
    await fixture.whenStable();
  }

  it('treats a definition without a kind as a select and renders no entity picker', () => {
    fixture.componentRef.setInput('filters', [
      {
        key: 'isActive',
        label: 'Active',
        options: [
          { label: 'Inactive', value: 0 },
          { label: 'Active', value: 1 },
        ],
      },
    ] satisfies readonly FilterDefinition[]);
    fixture.detectChanges();
    openFiltersPopover();

    expect(document.querySelector('app-entity-select')).toBeNull();
    expect(document.querySelector('.filter-bar__panel mat-select')).not.toBeNull();
  });

  function openFiltersPopover(): void {
    (
      fixture.nativeElement.querySelector('.filter-bar__pill--filters') as HTMLButtonElement | null
    )?.click();
    fixture.detectChanges();
  }

  /**
   * Drives the entity picker the way an operator does: focus the input, type
   * into the autocomplete, let the 300 ms source debounce fire, then click the
   * option as it renders in the overlay panel on `document.body`. The focus
   * step matters — the autocomplete trigger only opens its panel from an input
   * event on the focused element.
   */
  function selectEntityOption(name: string): void {
    const input = document.querySelector('app-entity-select input[matInput]') as HTMLInputElement;
    input.focus();
    input.value = name;
    input.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(300);
    fixture.detectChanges();

    const option = Array.from(document.querySelectorAll('mat-option')).find((candidate) =>
      candidate.textContent?.includes(name),
    ) as HTMLElement;
    option.click();
    fixture.detectChanges();
  }

  function tenantPage(items: readonly DropdownOption[]): Paginated<DropdownOption> {
    return {
      items: [...items],
      pagination: {
        total: items.length,
        per_page: 100,
        current_page: 1,
        last_page: 1,
        from: items.length > 0 ? 1 : null,
        to: items.length > 0 ? items.length : null,
      },
    };
  }
});

const filters: readonly FilterDefinition[] = [
  {
    key: 'isActive',
    label: 'Active',
    options: [
      { label: 'Inactive', value: 0 },
      { label: 'Active', value: 1 },
    ],
  },
];
