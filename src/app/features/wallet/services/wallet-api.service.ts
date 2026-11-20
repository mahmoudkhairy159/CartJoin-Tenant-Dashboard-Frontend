import { HttpContext } from '@angular/common/http';
import { WalletReconciliationRun } from '@domain/models/wallet.model';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { QueryParamValue, toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import {
  WalletAccount,
  WalletAccountStatusPayload,
  WalletAdjustment,
  WalletAdjustmentDecisionPayload,
  WalletAdjustmentPayload,
  WalletCaseResolvePayload,
  WalletExport,
  WalletExportDispatch,
  WalletExportPayload,
  WalletLedgerEntry,
  WalletLiability,
  WalletReconciliationCase,
} from '@domain/models/wallet.model';
import { newIdempotencyKey } from '@shared/utils/idempotency';
import { withRequestedPageSize } from '@shared/utils/list-query';
import {
  WalletAccountPageQuery,
  WalletAdjustmentPageQuery,
  WalletCasePageQuery,
  WalletLedgerPageQuery,
} from '../models/wallet-filters.model';
import {
  WALLET_PAGE_SIZE,
  walletAccountListParams,
  walletAdjustmentListParams,
  walletCaseListParams,
  walletLedgerListParams,
} from './wallet-query.util';

export interface WalletWriteOptions {
  context?: HttpContext;
}

/** What a lifecycle transition answers: the account's new status, and nothing else. */
export interface WalletLifecycleResult {
  public_id: string;
  status: { value: number; name: string; label: string } | null;
  frozen_at: string | null;
  closing_at: string | null;
  closed_at: string | null;
}

/**
 * The wallet, from `Modules/Wallet/routes/tenant-api.php`.
 *
 * Three module-wide behaviours this service exists to absorb:
 *
 * - **Single reads are wrapped in a named key** — `{account}`, `{case}`,
 *   `{export}`, `{adjustment}` — rather than being the payload. `ApiClient`
 *   passes those through untouched, so every one is unwrapped here instead of
 *   in five components.
 * - **Every list omits `per_page`** from its pagination block, so
 *   `withRequestedPageSize` restores the size the caller asked for.
 * - **The adjustment request carries its idempotency key in a header**, not in
 *   the body. Missing it is a 422 naming a field no payload contained, so the
 *   header is generated here when the caller supplies none.
 *
 * Unlike Loyalty next door, `WalletException` **does** have a renderer
 * (`bootstrap/app.php`, API-001), so a refused transition arrives as a real
 * **409** and a self-approval as a **403**, both with a localized message.
 */
@Injectable({ providedIn: 'root' })
export class WalletApiService {
  cashbackPolicy(currencyId: number) {
    return this.api.get<{currency_id: number; basis_points: number}>('wallet/cashback-policy', {
      params: toQueryParams({currency_id: currencyId}),
    });
  }

  saveCashbackPolicy(currencyId: number, basisPoints: number) {
    return this.api.put<{currency_id: number; basis_points: number}>('wallet/cashback-policy', {
      currency_id: currencyId, basis_points: basisPoints,
    });
  }

  listRuns(page = 1) {
    return this.api.get<Paginated<WalletReconciliationRun>>('wallet/reconciliation-runs', { params: toQueryParams({ page }) });
  }

  showRun(id: string, findingsPage = 1) {
    return this.api.get<{ run: WalletReconciliationRun }>(`wallet/reconciliation-runs/${id}`, {params: toQueryParams({findings_page: findingsPage})});
  }

  startRun(key: string) {
    return this.api.post<{ run: WalletReconciliationRun }>('wallet/reconciliation-runs', {request_key: key});
  }

  private readonly api = inject(ApiClient);

  private readonly accountsPath = 'wallet/accounts';
  private readonly adjustmentsPath = 'wallet/adjustments';
  private readonly casesPath = 'wallet/reconciliation-cases';
  private readonly exportsPath = 'wallet/exports';

  // ------------------------------------------------------------------
  // Accounts
  // ------------------------------------------------------------------

  listAccounts(
    query: WalletAccountPageQuery = {},
  ): Observable<Paginated<WalletAccount> | undefined> {
    return this.pagedGet<WalletAccount>(
      this.accountsPath,
      walletAccountListParams(query),
      query.per_page,
    );
  }

  showAccount(publicId: string): Observable<WalletAccount | undefined> {
    return this.api
      .get<{ account?: WalletAccount }>(`${this.accountsPath}/${publicId}`)
      .pipe(map((response) => response?.account));
  }

  /** Needs `ledger.show` on top of `accounts.show`. */
  listLedger(
    publicId: string,
    query: WalletLedgerPageQuery = {},
  ): Observable<Paginated<WalletLedgerEntry> | undefined> {
    return this.pagedGet<WalletLedgerEntry>(
      `${this.accountsPath}/${publicId}/ledger`,
      walletLedgerListParams(query),
      query.per_page,
    );
  }

  // ------------------------------------------------------------------
  // Lifecycle — three keys over four routes
  // ------------------------------------------------------------------

  freezeAccount(
    publicId: string,
    payload: WalletAccountStatusPayload,
    options: WalletWriteOptions = {},
  ): Observable<WalletLifecycleResult | undefined> {
    return this.lifecycle(publicId, 'freeze', payload, options);
  }

  unfreezeAccount(
    publicId: string,
    payload: WalletAccountStatusPayload,
    options: WalletWriteOptions = {},
  ): Observable<WalletLifecycleResult | undefined> {
    return this.lifecycle(publicId, 'unfreeze', payload, options);
  }

  /** ACTIVE or FROZEN → CLOSING. Gated by `accounts.close`, like `close`. */
  beginClosingAccount(
    publicId: string,
    payload: WalletAccountStatusPayload,
    options: WalletWriteOptions = {},
  ): Observable<WalletLifecycleResult | undefined> {
    return this.lifecycle(publicId, 'begin-closing', payload, options);
  }

  /**
   * CLOSING → CLOSED, and only when the balances are zero, no adjustment is
   * pending and no case is open. The client can see the first three; the case
   * check is server-side, so a 409 here is expected and is shown as the
   * server's own message.
   */
  abortClosingAccount(publicId: string, payload: WalletAccountStatusPayload, options: WalletWriteOptions = {}) {
    return this.lifecycle(publicId, 'abort-closing', payload, options);
  }

  closeAccount(
    publicId: string,
    payload: WalletAccountStatusPayload,
    options: WalletWriteOptions = {},
  ): Observable<WalletLifecycleResult | undefined> {
    return this.lifecycle(publicId, 'close', payload, options);
  }

  // ------------------------------------------------------------------
  // Adjustments — maker-checker
  // ------------------------------------------------------------------

  /**
   * ⚠️ Gated by `adjustments.approve`, **not** by `adjustments.request`: a role
   * that may raise an adjustment cannot necessarily read the queue.
   */
  listAdjustments(
    query: WalletAdjustmentPageQuery = {},
  ): Observable<Paginated<WalletAdjustment> | undefined> {
    return this.pagedGet<WalletAdjustment>(
      this.adjustmentsPath,
      walletAdjustmentListParams(query),
      query.per_page,
    );
  }

  /**
   * Raises an adjustment against one account.
   *
   * The idempotency key goes out as an **`Idempotency-Key` header**; the
   * backend also hashes the payload, so replaying the same key with different
   * values is a 409 rather than a silent no-op.
   */
  submitAdjustment(
    accountPublicId: string,
    payload: WalletAdjustmentPayload,
    options: WalletWriteOptions & { idempotencyKey?: string } = {},
  ): Observable<WalletAdjustment | undefined> {
    return this.api
      .post<{ adjustment?: WalletAdjustment }>(
        `${this.accountsPath}/${accountPublicId}/adjustments`,
        payload,
        {
          context: options.context,
          headers: { 'Idempotency-Key': options.idempotencyKey ?? newIdempotencyKey() },
        },
      )
      .pipe(map((response) => response?.adjustment));
  }

  /** A note and nothing else — there is no password step-up here, unlike loyalty. */
  approveAdjustment(
    publicId: string,
    payload: WalletAdjustmentDecisionPayload,
    options: WalletWriteOptions = {},
  ): Observable<WalletAdjustment | undefined> {
    return this.decide(publicId, 'approve', payload, options);
  }

  /** A separate key from approve, unlike every other maker-checker here. */
  rejectAdjustment(
    publicId: string,
    payload: WalletAdjustmentDecisionPayload,
    options: WalletWriteOptions = {},
  ): Observable<WalletAdjustment | undefined> {
    return this.decide(publicId, 'reject', payload, options);
  }

  // ------------------------------------------------------------------
  // Reconciliation cases
  // ------------------------------------------------------------------

  listCases(
    query: WalletCasePageQuery = {},
  ): Observable<Paginated<WalletReconciliationCase> | undefined> {
    return this.pagedGet<WalletReconciliationCase>(
      this.casesPath,
      walletCaseListParams(query),
      query.per_page,
    );
  }

  showCase(publicId: string): Observable<WalletReconciliationCase | undefined> {
    return this.api
      .get<{ case?: WalletReconciliationCase }>(`${this.casesPath}/${publicId}`)
      .pipe(map((response) => response?.case));
  }

  /** Only an open or investigating case; re-resolving a terminal one is a 409. */
  resolveCase(
    publicId: string,
    payload: WalletCaseResolvePayload,
    options: WalletWriteOptions = {},
  ): Observable<WalletReconciliationCase | undefined> {
    return this.api
      .post<{ case?: WalletReconciliationCase }>(
        `${this.casesPath}/${publicId}/resolve`,
        payload,
        options,
      )
      .pipe(map((response) => response?.case));
  }

  // ------------------------------------------------------------------
  // Reports and exports
  // ------------------------------------------------------------------

  /** One row per currency the store actually holds balances in. */
  liability(filters: Record<string, QueryParamValue> = {}): Observable<WalletLiability | undefined> {
    return this.api.get<WalletLiability>('wallet/liability', { params: toQueryParams(filters) });
  }

  /** Answers `202 {public_id, status}` where `status` is the enum case **name**. */
  startExport(
    payload: WalletExportPayload,
    options: WalletWriteOptions = {},
  ): Observable<WalletExportDispatch | undefined> {
    return this.api.post<WalletExportDispatch>(this.exportsPath, payload, options);
  }

  showExport(publicId: string): Observable<WalletExport | undefined> {
    return this.api
      .get<{ export?: WalletExport }>(`${this.exportsPath}/${publicId}`)
      .pipe(map((response) => response?.export));
  }

  downloadExport(publicId: string): Observable<Blob> {
    return this.api.getBlob(`${this.exportsPath}/${publicId}/download`);
  }

  caseAction(publicId: string, action: string, payload: Record<string, unknown>) {
    return this.api.post<{ case: WalletReconciliationCase }>(`${this.casesPath}/${publicId}/${action}`, payload);
  }

  private lifecycle(
    publicId: string,
    action: 'freeze' | 'unfreeze' | 'begin-closing' | 'abort-closing' | 'close',
    payload: WalletAccountStatusPayload,
    options: WalletWriteOptions,
  ): Observable<WalletLifecycleResult | undefined> {
    return this.api
      .post<{ account?: WalletLifecycleResult }>(
        `${this.accountsPath}/${publicId}/${action}`,
        payload,
        options,
      )
      .pipe(map((response) => response?.account));
  }

  private decide(
    publicId: string,
    verdict: 'approve' | 'reject',
    payload: WalletAdjustmentDecisionPayload,
    options: WalletWriteOptions,
  ): Observable<WalletAdjustment | undefined> {
    return this.api
      .post<{ adjustment?: WalletAdjustment }>(
        `${this.adjustmentsPath}/${publicId}/${verdict}`,
        payload,
        options,
      )
      .pipe(map((response) => response?.adjustment));
  }

  /** Every list in this module shares one shape and one omission. */
  private pagedGet<T>(
    path: string,
    params: Record<string, QueryParamValue>,
    requestedPageSize: number | undefined,
  ): Observable<Paginated<T> | undefined> {
    const perPage = requestedPageSize ?? WALLET_PAGE_SIZE;

    return this.api
      .get<Paginated<T>>(path, { params: toQueryParams(params) })
      .pipe(map((page) => withRequestedPageSize(page, perPage)));
  }
}
