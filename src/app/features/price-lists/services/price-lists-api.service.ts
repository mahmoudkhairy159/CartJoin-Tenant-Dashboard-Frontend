import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { QueryParamValue, toQueryParams } from '@core/api/query-params.util';
import { Paginated, Pagination } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { ListQuerySort, sortQueryParams } from '@shared/utils/list-query';
import {
  CustomerSegmentCriteria,
  CustomerSegmentPreview,
  CustomerSegmentVersion,
  PriceList,
  PriceListItem,
  PriceListMutationResult,
  PriceListPayload,
  SyncPriceListItemsPayload,
  UserGroup,
  UserGroupHistoryEntry,
  UserGroupMember,
  UserGroupPayload,
} from '@domain/models/price-list.model';
import {
  PRICE_LIST_SORTABLE_COLUMNS,
  USER_GROUP_SORTABLE_COLUMNS,
} from '../models/price-list-filters.model';

export interface PriceListWriteOptions {
  context?: HttpContext;
}

export interface PriceListListQuery {
  page?: number;
  per_page?: number;
  search?: string;
  userGroupId?: number;
  currencyId?: number;
  isActive?: 0 | 1;
  sort?: ListQuerySort;
}

export interface UserGroupListQuery {
  page?: number;
  per_page?: number;
  search?: string;
  isDefault?: 0 | 1;
  sort?: ListQuerySort;
}

export interface RevisionedPriceListItems {
  revision: number;
  page: Paginated<PriceListItem>;
}

interface RevisionedPriceListItemsResponse {
  revision: number;
  page: { data: PriceListItem[]; pagination: Pagination };
}

/** One page is plenty for a picker; search narrows it server-side. */
const GROUP_OPTIONS_PAGE_SIZE = 50;

/**
 * Negotiated pricing — both resources from
 * `Modules/PriceList/routes/tenant-api.php`:
 *
 * ```php
 * user-groups   index store show update destroy  + members / addMembers / removeMember
 * price-lists   index store show update destroy  + items / syncItems / deleteItem
 * ```
 *
 * **One service for both**, because a price list points at a user group and
 * neither is useful without the other. Composing `ApiClient` rather than
 * extending `CrudApiService`: the two resources are declared with
 * `Route::controller(...)->prefix(...)` and carry nested collections that a
 * single-resource base class has no room for.
 *
 */
@Injectable({ providedIn: 'root' })
export class PriceListsApiService {
  private readonly api = inject(ApiClient);

  private readonly priceListsPath = 'price-lists';
  private readonly userGroupsPath = 'user-groups';

  // ------------------------------------------------------------------
  // Price lists
  // ------------------------------------------------------------------

  listPriceLists(query: PriceListListQuery = {}): Observable<Paginated<PriceList> | undefined> {
    return this.api.get<Paginated<PriceList>>(this.priceListsPath, {
      params: toQueryParams(priceListListParams(query)),
    });
  }

  showPriceList(id: number): Observable<PriceList | undefined> {
    return this.api.get<PriceList>(`${this.priceListsPath}/${id}`, {
      params: toQueryParams({ include_items: 0 }),
    });
  }

  createPriceList(
    payload: PriceListPayload,
    options: PriceListWriteOptions = {},
  ): Observable<(PriceListMutationResult & { id: number }) | undefined> {
    return this.api.post<PriceListMutationResult & { id: number }>(this.priceListsPath, payload, options);
  }

  updatePriceList(
    id: number,
    payload: PriceListPayload,
    options: PriceListWriteOptions = {},
  ): Observable<PriceListMutationResult | undefined> {
    return this.api.put<PriceListMutationResult>(`${this.priceListsPath}/${id}`, payload, options);
  }

  destroyPriceList(id: number, expectedRevision: number): Observable<void | undefined> {
    return this.api.delete<void>(`${this.priceListsPath}/${id}`, {
      params: toQueryParams({ expected_revision: expectedRevision }),
    });
  }

  /** Read a page and its revision together so a stale page cannot borrow a newer revision. */
  priceListItems(
    id: number,
    query: { page: number; per_page: number },
  ): Observable<RevisionedPriceListItems | undefined> {
    return this.api
      .get<RevisionedPriceListItemsResponse>(`${this.priceListsPath}/${id}/items`, {
        params: toQueryParams({ ...query, include_revision: 1 }),
      })
      .pipe(
        map((response) =>
          response?.page
            ? {
                revision: response.revision,
                page: { items: response.page.data, pagination: response.page.pagination },
              }
            : undefined,
        ),
      );
  }

  /** Upserts the submitted rows. Other rows keep their current prices. */
  syncPriceListItems(
    id: number,
    payload: SyncPriceListItemsPayload,
    options: PriceListWriteOptions = {},
  ): Observable<PriceListMutationResult | undefined> {
    return this.api.post<PriceListMutationResult>(`${this.priceListsPath}/${id}/items`, payload, options);
  }

  deletePriceListItem(
    id: number,
    itemId: number,
    expectedRevision: number,
    options: PriceListWriteOptions = {},
  ): Observable<PriceListMutationResult | undefined> {
    return this.api.delete<PriceListMutationResult>(`${this.priceListsPath}/${id}/items/${itemId}`, {
      ...options,
      params: toQueryParams({ expected_revision: expectedRevision }),
    });
  }

  // ------------------------------------------------------------------
  // User groups
  // ------------------------------------------------------------------

  /**
   * `options` exists for the price-list screen, which reads this list only to
   * label its audience column and must stay silent when the role cannot see
   * groups.
   */
  listUserGroups(
    query: UserGroupListQuery = {},
    options: PriceListWriteOptions = {},
  ): Observable<Paginated<UserGroup> | undefined> {
    return this.api.get<Paginated<UserGroup>>(this.userGroupsPath, {
      ...options,
      params: toQueryParams({
        page: query.page,
        per_page: query.per_page,
        search: query.search,
        isDefault: query.isDefault,
        ...sortQueryParams(query.sort, USER_GROUP_SORTABLE_COLUMNS),
      }),
    });
  }

  showUserGroup(id: number): Observable<UserGroup | undefined> {
    return this.api.get<UserGroup>(`${this.userGroupsPath}/${id}`);
  }

  createUserGroup(
    payload: UserGroupPayload,
    options: PriceListWriteOptions = {},
  ): Observable<void | undefined> {
    return this.api.post<void>(this.userGroupsPath, payload, options);
  }

  updateUserGroup(
    id: number,
    payload: UserGroupPayload,
    options: PriceListWriteOptions = {},
  ): Observable<UserGroup | undefined> {
    return this.api.put<UserGroup>(`${this.userGroupsPath}/${id}`, payload, options);
  }

  destroyUserGroup(id: number): Observable<void | undefined> {
    return this.api.delete<void>(`${this.userGroupsPath}/${id}`);
  }

  archiveUserGroup(id: number): Observable<void | undefined> {
    return this.api.post<void>(`${this.userGroupsPath}/${id}/archive`, {});
  }

  userGroupHistory(id: number, page: number): Observable<Paginated<UserGroupHistoryEntry> | undefined> {
    return this.api.get<Paginated<UserGroupHistoryEntry>>(`${this.userGroupsPath}/${id}/history`, {
      params: { page },
    });
  }

  previewCustomerSegment(criteria: CustomerSegmentCriteria): Observable<CustomerSegmentPreview | undefined> {
    return this.api.post<CustomerSegmentPreview>(`${this.userGroupsPath}/segment-preview`, criteria);
  }

  showCustomerSegment(id: number): Observable<CustomerSegmentVersion | null | undefined> {
    return this.api.get<CustomerSegmentVersion | null>(`${this.userGroupsPath}/${id}/segment`);
  }

  publishCustomerSegment(
    id: number,
    criteria: CustomerSegmentCriteria,
    expectedRevision: number,
  ): Observable<CustomerSegmentVersion | undefined> {
    return this.api.post<CustomerSegmentVersion>(`${this.userGroupsPath}/${id}/segment`, {
      ...criteria,
      expected_revision: expectedRevision,
    });
  }

  refreshCustomerSegment(id: number): Observable<void | undefined> {
    return this.api.post<void>(`${this.userGroupsPath}/${id}/segment/refresh`);
  }

  userGroupMembers(
    id: number,
    query: { page?: number; per_page?: number } = {},
  ): Observable<Paginated<UserGroupMember> | undefined> {
    return this.api.get<Paginated<UserGroupMember>>(`${this.userGroupsPath}/${id}/members`, {
      params: toQueryParams({ page: query.page, per_page: query.per_page }),
    });
  }

  /** Adds the selected customers to the group. */
  addUserGroupMembers(
    id: number,
    userIds: readonly number[],
    options: PriceListWriteOptions = {},
  ): Observable<void | undefined> {
    return this.api.post<void>(
      `${this.userGroupsPath}/${id}/members`,
      { user_ids: userIds },
      options,
    );
  }

  removeUserGroupMember(id: number, userId: number): Observable<void | undefined> {
    return this.api.delete<void>(`${this.userGroupsPath}/${id}/members/${userId}`);
  }

  /**
   * Options for a user-group picker, built from the list. No `list-dropdown`
   * route exists for either resource on this guard.
   */
  userGroupOptionsSource(
    query: { search?: string; per_page?: number } = {},
  ): Observable<Paginated<DropdownOption> | undefined> {
    return this.listUserGroups({
      search: query.search,
      per_page: query.per_page ?? GROUP_OPTIONS_PAGE_SIZE,
    }).pipe(
      map((page) =>
        page
          ? {
              ...page,
              items: page.items.map((group) => ({
                id: group.id,
                name: group.name || `#${group.id}`,
              })),
            }
          : undefined,
      ),
    );
  }
}

/** `dateRange` is whitelisted but has no control; omitted. */
export function priceListListParams(query: PriceListListQuery): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page,
    search: query.search,
    userGroupId: query.userGroupId,
    currencyId: query.currencyId,
    isActive: query.isActive,
    ...sortQueryParams(query.sort, PRICE_LIST_SORTABLE_COLUMNS),
  };
}
