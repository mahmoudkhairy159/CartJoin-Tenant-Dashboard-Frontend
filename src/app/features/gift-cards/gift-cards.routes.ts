import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { GIFT_CARD_PERMISSIONS } from './gift-cards.permissions';

/**
 * Not `createCrudRoutes`: a card is addressed by a **UUID**, there is no edit
 * route at all — a card's fields are never changed, only its lifecycle and its
 * balance — and the liability report hangs off the same prefix.
 *
 * `liability` is declared **before** `:publicId` so the word is not captured as
 * an id, exactly as the route file orders `export` before `{id}` elsewhere in
 * this module.
 */
export const giftCardsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/gift-card-list/gift-card-list.component').then(
        (module) => module.GiftCardListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: GIFT_CARD_PERMISSIONS.show,
      title: 'giftCards.list.title',
      breadcrumb: 'giftCards.title',
    },
  },
  {
    path: 'new',
    loadComponent: () =>
      import('./pages/gift-card-issue/gift-card-issue.component').then(
        (module) => module.GiftCardIssueComponent,
      ),
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: GIFT_CARD_PERMISSIONS.create,
      title: 'giftCards.issue.title',
      breadcrumb: 'giftCards.issue.title',
    },
  },
  {
    // Before `:publicId`, or the word is captured as a card id.
    path: 'liability',
    loadComponent: () =>
      import('./pages/gift-card-liability/gift-card-liability.component').then(
        (module) => module.GiftCardLiabilityComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: GIFT_CARD_PERMISSIONS.liability,
      title: 'giftCardLiability.title',
      breadcrumb: 'giftCardLiability.title',
    },
  },
  {
    path: 'approvals',
    loadComponent: () => import('./pages/gift-card-approvals/gift-card-approvals.component')
      .then((module) => module.GiftCardApprovalsComponent),
    canMatch: [permissionGuard],
    data: {
      permission: GIFT_CARD_PERMISSIONS.show,
      title: 'giftCardApprovals.title',
      breadcrumb: 'giftCardApprovals.title',
    },
  },
  {
    path: 'reconciliation',
    loadComponent: () => import('./pages/operations/gift-card-cases.component').then((m) => m.GiftCardCasesComponent),
    canMatch: [permissionGuard],
    data: { kind: 'reconciliation', permission: 'gift-cards.reconciliation.show', title: 'giftCardOps.reconciliation', breadcrumb: 'giftCardOps.reconciliation' },
  },
  {
    path: 'security',
    loadComponent: () => import('./pages/operations/gift-card-cases.component').then((m) => m.GiftCardCasesComponent),
    canMatch: [permissionGuard],
    data: { kind: 'security', permission: 'gift-cards.security.show', title: 'giftCardOps.security', breadcrumb: 'giftCardOps.security' },
  },
  {
    path: 'purchases',
    loadComponent: () => import('./pages/operations/gift-card-purchases.component').then((m) => m.GiftCardPurchasesComponent),
    canMatch: [permissionGuard],
    data: { permission: 'gift-cards.purchase-offers.show', title: 'giftCardOps.purchases', breadcrumb: 'giftCardOps.purchases' },
  },
  {
    path: 'exports',
    loadComponent: () => import('./pages/operations/gift-card-exports.component').then((m) => m.GiftCardExportsComponent),
    canMatch: [permissionGuard],
    data: { permission: GIFT_CARD_PERMISSIONS.export, title: 'giftCardOps.exports', breadcrumb: 'giftCardOps.exports' },
  },
  {
    path: ':publicId/delivery',
    loadComponent: () => import('./pages/operations/gift-card-deliveries.component').then((m) => m.GiftCardDeliveriesComponent),
    canMatch: [permissionGuard],
    data: { permission: GIFT_CARD_PERMISSIONS.show, title: 'giftCardOps.deliveries', breadcrumb: 'giftCardOps.deliveries' },
  },
  {
    path: ':publicId',
    loadComponent: () =>
      import('./pages/gift-card-detail/gift-card-detail.component').then(
        (module) => module.GiftCardDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: GIFT_CARD_PERMISSIONS.show,
      title: 'giftCards.detail.title',
      breadcrumb: 'giftCards.detail.title',
    },
  },
];
