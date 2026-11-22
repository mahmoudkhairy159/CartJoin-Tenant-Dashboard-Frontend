import { I18nService } from '@core/i18n/i18n.service';
import { RecommendationExclusionScopeValues } from '@domain/enums/recommendation-exclusion-scope';
import { RecommendationPlacementValues } from '@domain/enums/recommendation-placement';
import { RecommendationRailValues } from '@domain/enums/recommendation-rail';
import {
  RecommendationExclusion,
  RecommendationMetricRow,
  RecommendationPin,
} from '@domain/models/recommendation.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';

export function exclusionColumns(
  i18n: I18nService,
): readonly DataTableColumn<RecommendationExclusion>[] {
  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
    },
    {
      reference: (row) => ({ type: 'product' as const, id: row.product_id }),
      key: 'product_id',
      header: i18n.instant('recommendations.exclusions.columns.product'),
      cell: (row) => (row.product_name || `#${row.product_id}`),
    },
    { key: 'scope', header: i18n.instant('recommendations.exclusions.columns.scope') },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function metricColumns(
  i18n: I18nService,
): readonly DataTableColumn<RecommendationMetricRow>[] {
  return [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
    },
    { key: 'day', header: i18n.instant('recommendations.performance.columns.day') },
    { key: 'rail', header: i18n.instant('recommendations.performance.columns.rail') },
    {
      key: 'impressions',
      header: i18n.instant('recommendations.performance.columns.impressions'),
      align: 'end',
    },
    {
      key: 'clicks',
      header: i18n.instant('recommendations.performance.columns.clicks'),
      align: 'end',
    },
    { key: 'ctr', header: i18n.instant('recommendations.performance.columns.ctr'), align: 'end' },
  ];
}

export function pinColumns(i18n: I18nService): readonly DataTableColumn<RecommendationPin>[] {
  return [
    {
      key: 'product_id',
      header: i18n.instant('recommendations.pins.fields.product'),
      reference: (row) => ({ type: 'product', id: row.product_id }),
      cell: (row) => row.product_name || `#${row.product_id}`,
    },
    {
      key: 'related_product_id',
      header: i18n.instant('recommendations.pins.fields.relatedProduct'),
      reference: (row) => ({ type: 'product', id: row.related_product_id }),
      cell: (row) => row.related_product_name || `#${row.related_product_id}`,
    },
    { key: 'placement', header: i18n.instant('recommendations.pins.fields.placement') },
    { key: 'sort_order', header: i18n.instant('recommendations.pins.fields.sortOrder'), align: 'end' },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function scopeLabels(i18n: I18nService): Record<string | number, string> {
  return Object.fromEntries(
    RecommendationExclusionScopeValues.map((value) => [
      value,
      i18n.instant(`recommendations.scopes.${value}`),
    ]),
  );
}

export function placementLabels(i18n: I18nService): Record<string | number, string> {
  return Object.fromEntries(
    RecommendationPlacementValues.map((value) => [
      value,
      i18n.instant(`recommendations.placements.${value}`),
    ]),
  );
}

export function railLabels(i18n: I18nService): Record<string | number, string> {
  return Object.fromEntries(
    RecommendationRailValues.map((value) => [
      value,
      i18n.instant(`recommendations.rails.${value}`),
    ]),
  );
}

/** The trailing windows the report offers; the API defaults to 30. */
export const RECOMMENDATION_WINDOWS = [7, 30, 90] as const;
