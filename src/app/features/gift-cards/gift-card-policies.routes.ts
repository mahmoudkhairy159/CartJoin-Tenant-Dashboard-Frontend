import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { GIFT_CARD_POLICY_PERMISSIONS } from './gift-cards.permissions';

/**
 * One page for both policy documents, switched by card type — the two are the
 * same shape and never differ enough to justify two routes.
 *
 * Policies carry their own permission group, so a role may configure how cards
 * are sold without being able to see the cards themselves.
 */
export const giftCardPoliciesRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/gift-card-policies/gift-card-policies.component').then(
        (module) => module.GiftCardPoliciesComponent,
      ),
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: GIFT_CARD_POLICY_PERMISSIONS.show,
      title: 'giftCardPolicies.title',
      breadcrumb: 'giftCardPolicies.title',
    },
  },
];
