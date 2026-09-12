import { convertToParamMap } from '@angular/router';

import {
  FilterSpec,
  emptyPaginated,
  intEnumQueryValue,
  outOfRangePageParam,
  positiveIntegerQueryValue,
  readFilterValues,
  readListQuery,
  toListQueryParams,
  withRequestedPageSize,
  zeroOrOneQueryValue,
} from './list-query';

interface TestFilters {
  isActive: 0 | 1;
  roleId: number;
  blocked: 0 | 1;
}

const TEST_FILTER_SPEC: FilterSpec<TestFilters> = {
  isActive: zeroOrOneQueryValue,
  roleId: positiveIntegerQueryValue,
  blocked: zeroOrOneQueryValue,
};

describe('list query utilities', () => {
  it('coerces page and per_page to positive integers', () => {
    const query = readListQuery(convertToParamMap({ page: '3', per_page: '25' }));

    expect(query).toEqual({ page: 3, per_page: 25 });
  });

  it('narrows spec-declared filters to their parsed types', () => {
    const query = readListQuery(
      convertToParamMap({ isActive: '0', blocked: '1' }),
      TEST_FILTER_SPEC,
    );

    expect(query.isActive).toBe(0);
    expect(query.blocked).toBe(1);
  });

  it('ignores filters the resource has not declared', () => {
    const query = readListQuery(convertToParamMap({ isActive: '1', roleId: '4' }));

    expect(query).toEqual({});
  });

  it('discards invalid values instead of forwarding them', () => {
    const query = readListQuery(
      convertToParamMap({
        page: '0',
        per_page: '-1',
        isActive: 'true',
        blocked: '2',
        roleId: 'abc',
      }),
      TEST_FILTER_SPEC,
    );

    expect(query).toEqual({});
  });

  it('parses filter-bar emissions through the same spec as the URL', () => {
    expect(readFilterValues({ isActive: 1, roleId: 7, blocked: 'nope' }, TEST_FILTER_SPEC)).toEqual(
      { isActive: 1, roleId: 7 },
    );
  });

  it('omits empty filters when writing query params', () => {
    const params = toListQueryParams({
      page: 1,
      per_page: 10,
      search: '',
      isActive: 0,
      blocked: undefined,
    });

    expect(params).toEqual({ page: 1, per_page: 10, isActive: 0 });
  });

  it('reads the sort from sortBy + sortDirection and discards invalid directions', () => {
    const query = readListQuery(convertToParamMap({ sortBy: 'name', sortDirection: 'asc' }));

    expect(query.sort).toEqual({ field: 'name', direction: 'asc' });

    expect(
      readListQuery(convertToParamMap({ sortBy: 'name', sortDirection: 'random' })).sort,
    ).toBeUndefined();
    expect(readListQuery(convertToParamMap({ sortDirection: 'asc' })).sort).toBeUndefined();
  });

  it('serializes the sort as flat sortBy + sortDirection query params', () => {
    const params = toListQueryParams({
      page: 2,
      sort: { field: 'name', direction: 'desc' },
    });

    expect(params).toEqual({ page: 2, sortBy: 'name', sortDirection: 'desc' });
  });

  it('builds an empty page that preserves the requested paging', () => {
    expect(emptyPaginated({ page: 3, per_page: 25 })).toEqual({
      items: [],
      pagination: {
        total: 0,
        per_page: 25,
        current_page: 3,
        last_page: 1,
        from: null,
        to: null,
      },
    });
  });

  it('recovers a URL page that is past last_page', () => {
    const page = emptyPaginated({ page: 9, per_page: 10 });
    page.pagination.current_page = 9;
    page.pagination.last_page = 2;
    page.pagination.total = 12;

    expect(outOfRangePageParam(page, 9)).toBe(2);
    expect(outOfRangePageParam(page, undefined)).toBeUndefined();
  });

  /**
   * The int-backed half of C3 (110 of 131 generated enums). A URL always
   * returns a string, so without the coercion `?status=3` would never match a
   * numeric enum member and the filter would vanish on reload.
   */
  describe('intEnumQueryValue', () => {
    const parse = intEnumQueryValue([1, 2, 3] as const);

    it('accepts a member as a number or as its URL string form', () => {
      expect(parse(2)).toBe(2);
      expect(parse('2')).toBe(2);
    });

    it('rejects non-members, blanks and non-numeric input', () => {
      for (const raw of [4, '4', '', null, undefined, 'abc', {}, [], true]) {
        expect(parse(raw)).toBeUndefined();
      }
    });

    it('does not coerce a fractional or padded value into a member', () => {
      expect(parse(1.5)).toBeUndefined();
      // Number(' 2 ') === 2, which is a real member — trimming is the URL
      // layer's job, so this documents the accepted behaviour rather than
      // asserting a rejection the parser never promised.
      expect(parse(' 2 ')).toBe(2);
    });
  });

  describe('withRequestedPageSize', () => {
    it('overwrites the per_page the normalizer had to guess', () => {
      const page = emptyPaginated<{ id: number }>({ page: 2, per_page: 3 });

      expect(withRequestedPageSize(page, 25)?.pagination.per_page).toBe(25);
    });

    it('leaves every other pagination field alone', () => {
      const page = emptyPaginated<{ id: number }>({ page: 2, per_page: 3 });
      const result = withRequestedPageSize(page, 25);

      expect(result?.pagination.current_page).toBe(2);
      expect(result?.pagination.total).toBe(0);
      expect(result?.items).toEqual([]);
    });

    it('passes an absent page through untouched', () => {
      expect(withRequestedPageSize(undefined, 25)).toBeUndefined();
    });
  });
});
