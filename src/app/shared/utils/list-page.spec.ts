import { Component, InjectionToken, inject } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, Observable, of, Subject, throwError } from 'rxjs';

import { Pagination } from '@core/models/paginated.model';
import { ListPageController } from './list-page';
import {
  FilterSpec,
  ListQuery,
  positiveIntegerQueryValue,
  zeroOrOneQueryValue,
} from './list-query';

type Row = { id: number };
type Page = { items: Row[]; pagination: Pagination };

const LIST_FETCH = new InjectionToken<(query: ListQuery) => Observable<Page | null | undefined>>(
  'LIST_FETCH',
);

describe('ListPageController', () => {
  let fixture: ComponentFixture<HostComponent>;
  let fetch: ReturnType<typeof makeFetch>;
  let controller: ListPageController<Row>;
  let queryParamMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  beforeEach(async () => {
    queryParamMap$ = new BehaviorSubject(convertToParamMap({}));
    fetch = makeFetch();

    await TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [
        provideRouter([{ path: 'items', children: [] }]),
        { provide: ActivatedRoute, useValue: { queryParamMap: queryParamMap$ } },
        { provide: LIST_FETCH, useValue: (query: ListQuery) => fetch(query) },
      ],
    });

    fixture = TestBed.createComponent(HostComponent);
    controller = fixture.componentInstance.list;
  });

  it('locks parent scope across URL tampering, clear, paging and retry', () => {
    const scoped = TestBed.runInInjectionContext(
      () =>
        new ListPageController<Row, { tenantId: number }>({
          fetch: (query) => fetch(query),
          filters: { tenantId: positiveIntegerQueryValue },
          fixedFilters: { tenantId: 42 },
        }),
    );
    queryParamMap$.next(convertToParamMap({ tenantId: '999', page: '2' }));
    expect(fetch).toHaveBeenLastCalledWith({ tenantId: 42, page: 2 });
    expect(scoped.query().tenantId).toBe(42);
    queryParamMap$.next(convertToParamMap({}));
    expect(scoped.isFiltered()).toBe(false);
    scoped.retry();
    expect(fetch).toHaveBeenLastCalledWith({ tenantId: 42 });
  });

  it('fetches with the query read from the URL and exposes the page', () => {
    queryParamMap$.next(convertToParamMap({ search: 'ops', page: '2', per_page: '25' }));

    expect(fetch).toHaveBeenCalledWith({
      search: 'ops',
      page: 2,
      per_page: 25,
    });
    expect(controller.status()).toBe('ready');
    expect(controller.page()?.items).toEqual([{ id: 1 }]);
  });

  it('surfaces a failed fetch as the error state with the backend message', () => {
    fetch.mockImplementationOnce(() => throwError(() => ({ statusCode: 500, message: 'boom' })));

    queryParamMap$.next(convertToParamMap({}));

    expect(controller.status()).toBe('error');
    expect(controller.errorMessage()).toBe('boom');
  });

  it('falls back to the generic message when the error carries none', () => {
    fetch.mockImplementationOnce(() => throwError(() => ({ statusCode: 0 })));

    queryParamMap$.next(convertToParamMap({}));

    expect(controller.errorMessage()).toBe('errors.generic');
  });

  it('retry re-issues the fetch with the current query', () => {
    queryParamMap$.next(convertToParamMap({ search: 'ops' }));
    fetch.mockClear();

    controller.retry();

    expect(fetch).toHaveBeenCalledWith({ search: 'ops' });
  });

  it('cancels a superseded slow request so its late result cannot replace the current page', () => {
    const slow = new Subject<Page>();
    const current = new Subject<Page>();
    fetch.mockImplementationOnce(() => slow).mockImplementationOnce(() => current);

    queryParamMap$.next(convertToParamMap({ search: 'old' }));
    expect(slow.observed).toBe(true);

    queryParamMap$.next(convertToParamMap({ search: 'current' }));
    expect(slow.observed).toBe(false);
    expect(current.observed).toBe(true);

    current.next(fullPage([{ id: 2 }]));
    expect(controller.page()?.items).toEqual([{ id: 2 }]);
    expect(controller.status()).toBe('ready');

    // A misbehaving/late source cannot write through the cancelled subscription.
    slow.next(fullPage([{ id: 1 }]));
    expect(controller.page()?.items).toEqual([{ id: 2 }]);
  });

  it('recovering from an out-of-range page navigates back to last_page', () => {
    const spy = navigateSpy();
    // Three pages of results exist, but ?page=7 was requested.
    fetch.mockImplementationOnce(() => of(fullPage([{ id: 1 }], 3, 7)));

    queryParamMap$.next(convertToParamMap({ page: '7' }));

    expect(mergedParams(spy)).toMatchObject({ page: 3 });
  });

  it('clears the page param entirely when the list emptied out', () => {
    const spy = navigateSpy();
    fetch.mockImplementationOnce(() => of(fullPage([], 1, 7)));

    queryParamMap$.next(convertToParamMap({ page: '7' }));

    expect(mergedParams(spy)).toMatchObject({ page: null });
  });

  it('applySort merges sortBy/sortDirection and restarts at page 1', () => {
    const spy = navigateSpy();

    controller.applySort({ field: 'email', direction: 'desc' });

    expect(mergedParams(spy)).toMatchObject({
      sortBy: 'email',
      sortDirection: 'desc',
      page: 1,
    });
  });

  it('applySort with null clears the sort params', () => {
    const spy = navigateSpy();

    controller.applySort(null);

    expect(mergedParams(spy)).toMatchObject({
      sortBy: null,
      sortDirection: null,
      page: 1,
    });
  });

  it('updateQueryParams clears a param on null and replaces history', () => {
    const spy = navigateSpy();

    controller.updateQueryParams({ search: null, page: 1 });

    expect(mergedParams(spy)).toMatchObject({ search: null, page: 1 });
    const calls = spy.mock.calls as unknown[][];
    const merge = calls.find((call) => (call[0] as unknown[]).length === 0);
    expect((merge?.[1] as { replaceUrl?: boolean } | undefined)?.replaceUrl).toBe(true);
  });

  it('stops fetching once the host component is destroyed', () => {
    queryParamMap$.next(convertToParamMap({ page: '3' }));
    fetch.mockClear();

    fixture.destroy();
    queryParamMap$.next(convertToParamMap({ page: '4' }));

    expect(fetch).not.toHaveBeenCalled();
  });

  function navigateSpy(): ReturnType<typeof vi.spyOn> {
    return vi.spyOn(TestBed.inject(Router), 'navigate');
  }

  function mergedParams(spy: ReturnType<typeof vi.spyOn>): Record<string, unknown> {
    const calls = spy.mock.calls as unknown[][];
    const merge = calls.find((call) => (call[0] as unknown[]).length === 0);
    return (merge?.[1] as { queryParams?: Record<string, unknown> } | undefined)?.queryParams ?? {};
  }
});

function makeFetch() {
  return vi.fn((_query: ListQuery): Observable<Page> => of(fullPage([{ id: 1 }])));
}

function fullPage(items: Row[], lastPage = 1, currentPage = 1): Page {
  return {
    items,
    pagination: {
      total: items.length,
      per_page: 10,
      current_page: currentPage,
      last_page: lastPage,
      from: items.length ? 1 : null,
      to: items.length || null,
    },
  };
}

/** Minimal injection-context host so the controller gets a real DestroyRef. */
@Component({
  standalone: true,
  template: '',
})
class HostComponent {
  readonly list = new ListPageController<Row>({ fetch: inject(LIST_FETCH) });
}

interface TestFilters {
  isActive: 0 | 1;
  roleId: number;
}

const TEST_FILTER_SPEC: FilterSpec<TestFilters> = {
  isActive: zeroOrOneQueryValue,
  roleId: positiveIntegerQueryValue,
};

@Component({ standalone: true, template: '' })
class FilteredHostComponent {
  readonly list = new ListPageController<Row, TestFilters>({
    fetch: inject(LIST_FETCH),
    filters: TEST_FILTER_SPEC,
  });
}

describe('ListPageController declared filters', () => {
  let fixture: ComponentFixture<FilteredHostComponent>;
  let controller: ListPageController<Row, TestFilters>;
  let queryParamMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  beforeEach(async () => {
    queryParamMap$ = new BehaviorSubject(convertToParamMap({}));

    await TestBed.configureTestingModule({
      imports: [FilteredHostComponent],
      providers: [
        provideRouter([{ path: 'items', children: [] }]),
        { provide: ActivatedRoute, useValue: { queryParamMap: queryParamMap$ } },
        {
          provide: LIST_FETCH,
          useValue: (_query: ListQuery): Observable<Page> => of(fullPage([{ id: 1 }])),
        },
      ],
    });

    fixture = TestBed.createComponent(FilteredHostComponent);
    controller = fixture.componentInstance.list;
  });

  it('reads only the declared filters from the URL', () => {
    queryParamMap$.next(convertToParamMap({ isActive: '1', roleId: '4', blocked: '1' }));

    expect(controller.query()).toEqual({ isActive: 1, roleId: 4 });
  });

  it('exposes search plus declared filters as the filter-bar query', () => {
    queryParamMap$.next(convertToParamMap({ search: 'ops', isActive: '0' }));

    expect(controller.filterQuery()).toEqual({
      search: 'ops',
      isActive: 0,
      roleId: undefined,
    });
    expect(controller.isFiltered()).toBe(true);
  });

  it('reports an unfiltered list when nothing narrows it', () => {
    queryParamMap$.next(convertToParamMap({ page: '2' }));

    expect(controller.isFiltered()).toBe(false);
  });

  it('applyFilters writes every declared filter and restarts at page 1', () => {
    const spy = vi.spyOn(TestBed.inject(Router), 'navigate');

    controller.applyFilters({ search: 'ops', isActive: 1 });

    expect(params(spy)).toMatchObject({
      search: 'ops',
      isActive: 1,
      // Omitted from the emission, so its param is cleared rather than left stale.
      roleId: null,
      page: 1,
    });
  });

  it('clearFilters nulls search, every declared filter, and the page', () => {
    const spy = vi.spyOn(TestBed.inject(Router), 'navigate');

    controller.clearFilters();

    expect(params(spy)).toEqual({
      search: null,
      isActive: null,
      roleId: null,
      page: null,
    });
  });

  function params(spy: ReturnType<typeof vi.spyOn>): Record<string, unknown> {
    const calls = spy.mock.calls as unknown[][];
    const merge = calls.find((call) => (call[0] as unknown[]).length === 0);
    return (merge?.[1] as { queryParams?: Record<string, unknown> } | undefined)?.queryParams ?? {};
  }
});
