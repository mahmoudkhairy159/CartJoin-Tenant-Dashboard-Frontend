import { InjectionToken, Type } from '@angular/core';
import { PermissionKey } from '@core/authorization/permission-keys';
import { FilterSpec } from './list-query';

/** Parent scope is supplied by a detail page, never trusted from the URL. */
export const RELATED_LIST_SCOPE = new InjectionToken<Readonly<Record<string, number>>>(
  'RELATED_LIST_SCOPE',
);

export interface RelatedListTab {
  id: string;
  labelKey: string;
  icon: string;
  permission: PermissionKey;
  scope: Readonly<Record<string, number>>;
  filters: FilterSpec<object>;
  inputs?: Record<string, unknown>;
  load: () => Promise<Type<unknown>>;
}
