import { Routes } from '@angular/router';

import { createCrudRoutes } from '@shared/utils/crud-routes';
import { FAQ_CATEGORY_PERMISSIONS, FAQ_PERMISSIONS } from './faqs.permissions';

/**
 * `createCrudRoutes` without the detail loader: a FAQ's `show` response is the
 * list row plus its translation bundle, which is exactly what the edit form
 * reads — a separate read-only page would be a second request to see the same
 * fields. The editor is at
 * `/faqs/7/edit`, and `/faqs/7` is simply not declared.
 */
export const faqsRoutes: Routes = createCrudRoutes({
  namespace: 'faqs',
  permissions: FAQ_PERMISSIONS,
  loaders: {
    list: () =>
      import('./pages/faq-list/faq-list.component').then((module) => module.FaqListComponent),
    form: () =>
      import('./pages/faq-form/faq-form.component').then((module) => module.FaqFormComponent),
  },
});

export const faqCategoriesRoutes: Routes = createCrudRoutes({
  namespace: 'faqCategories',
  permissions: FAQ_CATEGORY_PERMISSIONS,
  loaders: {
    list: () =>
      import('./pages/faq-category-list/faq-category-list.component').then(
        (module) => module.FaqCategoryListComponent,
      ),
    form: () =>
      import('./pages/faq-category-form/faq-category-form.component').then(
        (module) => module.FaqCategoryFormComponent,
      ),
  },
});
