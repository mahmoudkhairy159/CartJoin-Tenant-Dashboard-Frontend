import { TranslationMap } from '@shared/utils/translations';

/**
 * Fields of `CategoryTranslation` — `Modules/Category/App/Models/Category.php`
 * `$translatedAttributes`. The slug is client-supplied and required per locale
 * (no `eloquent-sluggable` here — contrast Brands).
 */
export interface CategoryTranslationFields {
  name: string | null;
  slug: string | null;
  meta_title: string | null;
  meta_description: string | null;
  description: string | null;
}

export type CategoryTranslations = TranslationMap<CategoryTranslationFields>;

export interface CategoryParentSummary {
  id: number;
  name: string;
}

/** Detail-only (`showWith()` eager-loads `tenant`; `indexWith()` does not). */
export interface CategoryTenantSummary {
  id: number;
  name: string;
  code: string;
}

/**
 * One row shape for list **and** detail — both resolve to `CategoryResource`
 * (`CategoryController::resourceClass()` / `collectionClass()`). Differences
 * are absence, not shape: `tenant` only on detail, `children` only on `/tree`,
 * `updated_at` serialised `null` on list rows (the index `select()` omits it).
 */
export interface Category {
  id: number;
  parent_id: number | null;
  /** Current-locale projection; bind forms from `translations` instead. */
  name: string | null;
  slug: string | null;
  description: string | null;
  image_url: string | null;
  icon_url: string | null;
  sort_order: number | null;
  tenant_id: number;
  /** Raw S3 storage keys — never render as URLs (signed `*_url` exists). */
  image?: string | null;
  icon?: string | null;
  meta_title?: string | null;
  meta_description?: string | null;
  is_active: 0 | 1;
  /** ISO-8601 with offset (`toISO8601String()`); `null` on list rows. */
  updated_at: string | null;
  created_at: string | null;
  parent?: CategoryParentSummary | null;
  tenant?: CategoryTenantSummary;
  translations?: CategoryTranslations;
}

/** `/tree` node: same resource with the recursive children relation loaded. */
export interface CategoryTreeNode extends Category {
  children: CategoryTreeNode[];
}

export interface CategoryLocalePayload {
  name: string;
  slug: string;
  meta_title?: string | null;
  meta_description?: string | null;
  description?: string | null;
}

/**
 * No `tenant_id` on create or update: the request rules do not accept it and the
 * controller derives the acting store from the token. Create and update
 * therefore carry the same shape.
 */
export interface CategoryCreatePayload {
  en: CategoryLocalePayload;
  ar: CategoryLocalePayload;
  parent_id?: number | null;
  sort_order?: number | null;
  is_active: 0 | 1;
  image?: File;
  icon?: File;
}

export type CategoryUpdatePayload = CategoryCreatePayload;

export interface CategoryDropdownOption {
  id: number;
  name: string;
  image_url: string | null;
}
