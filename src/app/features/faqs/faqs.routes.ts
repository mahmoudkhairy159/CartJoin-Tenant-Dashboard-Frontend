import { Routes } from '@angular/router';

import { createCrudRoutes } from '@shared/utils/crud-routes';
import { FAQ_CATEGORY_PERMISSIONS, FAQ_PERMISSIONS } from './faqs.permissions';

/**
 * Both resources declare a detail route.
 *
 * `GET /{id}` is not merely what the editor reads. A FAQ's answer is rich text
 * the storefront renders as HTML and the list shows only the question, so the
 * detail page is the first place the answer is legible — and it goes through
 * `app-content-viewer` rather than the editor. `show` is also the only route
 * that returns the full translations bundle for either resource.
 *
 * `:id` is guarded by `show` and `:id/edit` by `update`, so a read-only role
 * has a record page to land on.
 */
export const faqsRoutes: Routes = createCrudRoutes({
  namespace: 'faqs',
  permissions: FAQ_PERMISSIONS,
  loaders: {
    list: () =>
      import('./pages/faq-list/faq-list.component').then((module) => module.FaqListComponent),
    form: () =>
      import('./pages/faq-form/faq-form.component').then((module) => module.FaqFormComponent),
    detail: () =>
      import('./pages/faq-detail/faq-detail.component').then((module) => module.FaqDetailComponent),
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
    detail: () =>
      import('./pages/faq-category-detail/faq-category-detail.component').then(
        (module) => module.FaqCategoryDetailComponent,
      ),
  },
});
