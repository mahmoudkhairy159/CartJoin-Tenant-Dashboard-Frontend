import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { REVIEW_PERMISSIONS } from './reviews.permissions';

/**
 * Reviews. The moderation verbs each have their own key and gate themselves on
 * the detail page, so the routes need only `reviews.show`.
 */
export const reviewsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/review-list/review-list.component').then(
        (module) => module.ReviewListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: REVIEW_PERMISSIONS.show,
      title: 'reviews.list.title',
      breadcrumb: 'reviews.title',
    },
  },
  {
    path: 'reports',
    loadComponent: () => import('./pages/review-reports.component').then((module) => module.ReviewReportsComponent),
    canMatch: [permissionGuard],
    data: { permission: REVIEW_PERMISSIONS.reject, title: 'reviews.reports.title' },
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./pages/review-detail/review-detail.component').then(
        (module) => module.ReviewDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: REVIEW_PERMISSIONS.show,
      title: 'reviews.detail.title',
      breadcrumb: 'reviews.detail.title',
    },
  },
];

/** Questions borrow the review keys: reading them is `reviews.show`. */
export const questionsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/question-list/question-list.component').then(
        (module) => module.QuestionListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: REVIEW_PERMISSIONS.show,
      title: 'reviews.questions.title',
      breadcrumb: 'reviews.questions.title',
    },
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./pages/question-detail/question-detail.component').then(
        (module) => module.QuestionDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: REVIEW_PERMISSIONS.show,
      title: 'reviews.questions.detail.title',
      breadcrumb: 'reviews.questions.detail.title',
    },
  },
];

/**
 * The setting's single key covers reading as well as writing — the same
 * controller method serves both verbs — so there is no read-only variant.
 */
export const reviewSettingsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/review-settings/review-settings.component').then(
        (module) => module.ReviewSettingsComponent,
      ),
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: REVIEW_PERMISSIONS.settings,
      title: 'reviews.settings.title',
      breadcrumb: 'reviews.settings.title',
    },
  },
];
