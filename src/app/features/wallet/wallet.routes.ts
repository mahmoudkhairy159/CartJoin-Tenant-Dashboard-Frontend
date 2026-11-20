import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { WALLET_PERMISSIONS } from './wallet.permissions';

/**
 * Not `createCrudRoutes`: nothing in this module is created or edited from the
 * dashboard. Accounts are opened lazily by checkout, adjustments go through
 * maker-checker, and cases are raised by the reconciliation detector — so
 * every route here is a read plus a command.
 *
 * The adjustment queue is guarded by **`adjustments.approve`**, matching the
 * route file: `adjustments.request` opens the form on an account, not this
 * list.
 */
export const walletRoutes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'accounts',
  },
  {
    path: 'accounts',
    loadComponent: () =>
      import('./pages/wallet-account-list/wallet-account-list.component').then(
        (module) => module.WalletAccountListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: WALLET_PERMISSIONS.accountsShow,
      title: 'wallet.accounts.title',
      breadcrumb: 'wallet.accounts.title',
    },
  },
  {
    path: 'accounts/:id',
    loadComponent: () =>
      import('./pages/wallet-account-detail/wallet-account-detail.component').then(
        (module) => module.WalletAccountDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      // The ledger tab gates itself on `ledger.show`; opening the page needs
      // only `accounts.show`.
      permission: WALLET_PERMISSIONS.accountsShow,
      title: 'wallet.accounts.detail.title',
      breadcrumb: 'wallet.accounts.detail.title',
    },
  },
  {
    path: 'cashback-policy',
    loadComponent: () => import('./pages/wallet-cashback-policy.component').then(module => module.WalletCashbackPolicyComponent),
    canMatch: [permissionGuard],
    data: { permission: WALLET_PERMISSIONS.cashbackManage, title: 'walletOps.cashbackPolicy', breadcrumb: 'walletOps.cashbackPolicy' },
  },
  {
    path: 'adjustments',
    loadComponent: () =>
      import('./pages/wallet-adjustment-list/wallet-adjustment-list.component').then(
        (module) => module.WalletAdjustmentListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: WALLET_PERMISSIONS.adjustmentsApprove,
      title: 'wallet.adjustments.title',
      breadcrumb: 'wallet.adjustments.title',
    },
  },
  {
    path: 'reconciliation-cases',
    loadComponent: () =>
      import('./pages/wallet-case-list/wallet-case-list.component').then(
        (module) => module.WalletCaseListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: WALLET_PERMISSIONS.reconciliationShow,
      title: 'wallet.cases.title',
      breadcrumb: 'wallet.cases.title',
    },
  },
  {
    path: 'reconciliation-cases/:id',
    loadComponent: () =>
      import('./pages/wallet-case-detail/wallet-case-detail.component').then(
        (module) => module.WalletCaseDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: WALLET_PERMISSIONS.reconciliationShow,
      title: 'wallet.cases.detail.title',
      breadcrumb: 'wallet.cases.detail.title',
    },
  },
  {
    // Two panels, two keys: liability and the export gate themselves, and
    // `liability.show` is the one that makes the page worth opening.
    path: 'reports',
    loadComponent: () =>
      import('./pages/wallet-reports/wallet-reports.component').then(
        (module) => module.WalletReportsComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: WALLET_PERMISSIONS.liabilityShow,
      title: 'wallet.reports.title',
      breadcrumb: 'wallet.reports.title',
    },
  },
];
