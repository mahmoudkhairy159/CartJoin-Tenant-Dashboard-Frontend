import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { QueryParamValue, toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { ListQuerySort, sortQueryParams } from '@shared/utils/list-query';
import { AttributeType } from '@domain/enums/attribute-type';
import { withEntityDetails } from '@shared/components/entity-select/entity-select-options.service';
import {
  Attribute,
  AttributeGroup,
  AttributeGroupPayload,
  AttributePayload,
  AttributeValue,
  AttributeValuePayload,
} from '@domain/models/attribute.model';

export interface AttributeWriteOptions {
  context?: HttpContext;
}

export interface AttributeListQuery {
  page?: number;
  per_page?: number;
  search?: string;
  type?: AttributeType;
  attributeGroupId?: number;
  isFilterable?: 0 | 1;
  isRequired?: 0 | 1;
  sort?: ListQuerySort;
}

/**
 * `BaseController::indexSortableColumns()` — the base three plus the domain
 * columns that physically exist on `attributes`.
 * `name` lives on `attribute_translations` and is not sortable.
 */
export const ATTRIBUTE_SORTABLE_COLUMNS = ['id', 'created_at', 'updated_at', 'type'] as const;

export interface AttributeGroupListQuery {
  page?: number;
  per_page?: number;
  search?: string;
}

export interface AttributeValueListQuery {
  page?: number;
  per_page?: number;
  search?: string;
  attributeId?: number;
}

/**
 * The store's attribute vocabulary — three apiResources in
 * `Modules/Product/routes/tenant-api.php`:
 *
 * ```php
 * product/attribute-groups   AttributeGroupController   catalog.attributes.manage
 * product/attributes         AttributeController        catalog.attributes.manage
 * product/attribute-values   AttributeValueController   catalog.attributes.manage
 * ```
 *
 * **One service for all three**, because they are one feature: a value has no
 * meaning without its attribute, and an attribute none without its type. They
 * also share a single permission key — `catalog.attributes.manage` gates reads
 * as well as writes, so there is nothing to split along.
 *
 * This composes `ApiClient` rather than extending `CrudApiService`, which is
 * built around one resource path. Each level keeps its own explicit methods so a
 * caller cannot reach for an inherited `toggleActive` or `export` that none of
 * the three has.
 */
@Injectable({ providedIn: 'root' })
export class AttributesApiService {
  private readonly api = inject(ApiClient);

  readonly groupPickerSource = withEntityDetails(
    (query) => this.listGroups(query).pipe(map((page) => page && {
      ...page,
      items: page.items.map((group) => ({ id: group.id, name: group.name || `#${group.id}` })),
    })),
    (id, context) => this.showGroup(id, context),
  );

  private readonly groupsPath = 'product/attribute-groups';
  private readonly attributesPath = 'product/attributes';
  private readonly valuesPath = 'product/attribute-values';

  // ------------------------------------------------------------------
  // Groups — `AttributeGroupController::indexFilters()` reads `search` only
  // ------------------------------------------------------------------

  listGroups(
    query: AttributeGroupListQuery = {},
  ): Observable<Paginated<AttributeGroup> | undefined> {
    return this.api.get<Paginated<AttributeGroup>>(this.groupsPath, {
      params: toQueryParams(paging(query)),
    });
  }

  showGroup(id: number, context?: HttpContext): Observable<AttributeGroup | undefined> {
    return this.api.get<AttributeGroup>(`${this.groupsPath}/${id}`, { context });
  }

  createGroup(
    payload: AttributeGroupPayload,
    options: AttributeWriteOptions = {},
  ): Observable<AttributeGroup | undefined> {
    return this.api.post<AttributeGroup>(this.groupsPath, payload, options);
  }

  updateGroup(
    id: number,
    payload: AttributeGroupPayload,
    options: AttributeWriteOptions = {},
  ): Observable<AttributeGroup | undefined> {
    return this.api.put<AttributeGroup>(`${this.groupsPath}/${id}`, payload, options);
  }

  destroyGroup(id: number): Observable<void | undefined> {
    return this.api.delete<void>(`${this.groupsPath}/${id}`);
  }

  // ------------------------------------------------------------------
  // Attributes
  // ------------------------------------------------------------------

  listAttributes(query: AttributeListQuery = {}): Observable<Paginated<Attribute> | undefined> {
    return this.api.get<Paginated<Attribute>>(this.attributesPath, {
      params: toQueryParams({
        ...paging(query),
        type: query.type,
        attributeGroupId: query.attributeGroupId,
        isFilterable: query.isFilterable,
        isRequired: query.isRequired,
        ...sortQueryParams(query.sort, ATTRIBUTE_SORTABLE_COLUMNS),
      }),
    });
  }

  showAttribute(id: number): Observable<Attribute | undefined> {
    return this.api.get<Attribute>(`${this.attributesPath}/${id}`);
  }

  /**
   * Creates an attribute, optionally with its values in the same call.
   *
   * The inline `values` shape requires both `label` and `value` per locale once
   * the array is present at all, so an empty row is a 422 rather than a silently
   * dropped blank.
   */
  createAttribute(
    payload: AttributePayload,
    options: AttributeWriteOptions = {},
  ): Observable<Attribute | undefined> {
    return this.api.post<Attribute>(this.attributesPath, payload, options);
  }

  updateAttribute(
    id: number,
    payload: AttributePayload,
    options: AttributeWriteOptions = {},
  ): Observable<Attribute | undefined> {
    return this.api.put<Attribute>(`${this.attributesPath}/${id}`, payload, options);
  }

  destroyAttribute(id: number): Observable<void | undefined> {
    return this.api.delete<void>(`${this.attributesPath}/${id}`);
  }

  // ------------------------------------------------------------------
  // Values
  // ------------------------------------------------------------------

  listValues(
    query: AttributeValueListQuery = {},
  ): Observable<Paginated<AttributeValue> | undefined> {
    return this.api.get<Paginated<AttributeValue>>(this.valuesPath, {
      params: toQueryParams({ ...paging(query), attributeId: query.attributeId }),
    });
  }

  createValue(
    payload: AttributeValuePayload,
    options: AttributeWriteOptions = {},
  ): Observable<AttributeValue | undefined> {
    return this.api.post<AttributeValue>(this.valuesPath, payload, options);
  }

  updateValue(
    id: number,
    payload: AttributeValuePayload,
    options: AttributeWriteOptions = {},
  ): Observable<AttributeValue | undefined> {
    return this.api.put<AttributeValue>(`${this.valuesPath}/${id}`, payload, options);
  }

  destroyValue(id: number): Observable<void | undefined> {
    return this.api.delete<void>(`${this.valuesPath}/${id}`);
  }
}

/** The paging and search every one of the three indexes shares. */
function paging(query: {
  page?: number;
  per_page?: number;
  search?: string;
}): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page,
    search: query.search,
  };
}
