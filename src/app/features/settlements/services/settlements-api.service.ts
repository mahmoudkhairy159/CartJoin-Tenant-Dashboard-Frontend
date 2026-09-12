import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import {
  Payout,
  PayoutCancelPayload,
  PayoutFailPayload,
  PayoutHoldPayload,
  PayoutPaidPayload,
  Settlement,
  SettlementAdjustPayload,
  SettlementApprovePayload,
  SettlementDisputePayload,
  SettlementExportPayload,
  SettlementGeneratePayload,
  SettlementSetting,
  SettlementSettingPayload,
} from '@domain/models/settlement.model';
import {
  PayoutPageQuery,
  SettlementPageQuery,
  SettlementSettingPageQuery,
} from '../models/settlement-filters.model';
import {
  payoutListParams,
  settlementListParams,
  settlementSettingListParams,
} from './settlement-query.util';

export interface SettlementWriteOptions {
  context?: HttpContext;
}

/** `POST /settlements/{id}/adjust` answers this and nothing else. */
export interface SettlementAdjustResult {
  adjustment_id: number | null;
}

/**
 * Settlements, payouts and settlement settings, from
 * `Modules/SettlementPayout/routes/tenant-api.php`.
 *
 * Three behaviours this service exists to absorb:
 *
 * - **Approving a settlement answers a `Payout`**, not the settlement. It is
 *   the act that creates one, and it is idempotent: a statement that already
 *   has a payout returns that payout unchanged.
 * - **Generating may answer no settlement at all.** When the window holds no
 *   activity the controller returns **200 with a message and no `data`**, so
 *   `undefined` here is a real answer rather than a failure.
 * - **Settlement settings are addressed by vendor id**, and the single `PUT`
 *   is an upsert — there is no create, no per-row update and no delete.
 *
 * `settlements/generate` and `settlements/export` are declared before
 * `settlements/{settlement}` so neither word is captured as a numeric id.
 */
@Injectable({ providedIn: 'root' })
export class SettlementsApiService {
  private readonly api = inject(ApiClient);

  private readonly settlementsPath = 'settlements';
  private readonly payoutsPath = 'payouts';
  private readonly settingsPath = 'settlement-settings';

  // ------------------------------------------------------------------
  // Settlements
  // ------------------------------------------------------------------

  listSettlements(query: SettlementPageQuery = {}): Observable<Paginated<Settlement> | undefined> {
    return this.api.get<Paginated<Settlement>>(this.settlementsPath, {
      params: toQueryParams(settlementListParams(query)),
    });
  }

  /**
   * ⚠️ Answers no line items. The controller eager-loads `lines` and
   * `payouts`, but `SettlementResource` serialises neither, so the breakdown
   * behind the three totals is not readable from this guard.
   */
  showSettlement(id: number): Observable<Settlement | undefined> {
    return this.api.get<Settlement>(`${this.settlementsPath}/${id}`);
  }

  /** `undefined` means "no activity in that window", not a failure. */
  generateSettlement(
    payload: SettlementGeneratePayload,
    options: SettlementWriteOptions = {},
  ): Observable<Settlement | undefined> {
    return this.api.post<Settlement>(`${this.settlementsPath}/generate`, payload, options);
  }

  /** Answers the **payout** it created, or the one that already existed. */
  approveSettlement(
    id: number,
    payload: SettlementApprovePayload,
    options: SettlementWriteOptions = {},
  ): Observable<Payout | undefined> {
    return this.api.post<Payout>(`${this.settlementsPath}/${id}/approve`, payload, options);
  }

  disputeSettlement(
    id: number,
    payload: SettlementDisputePayload,
    options: SettlementWriteOptions = {},
  ): Observable<Settlement | undefined> {
    return this.api.post<Settlement>(`${this.settlementsPath}/${id}/dispute`, payload, options);
  }

  /** Takes no body: resolving simply returns the statement to CLOSED. */
  resolveSettlementDispute(id: number): Observable<Settlement | undefined> {
    return this.api.post<Settlement>(`${this.settlementsPath}/${id}/resolve-dispute`, undefined);
  }

  /**
   * ⚠️ The adjustment is **vendor- and currency-scoped**, not
   * settlement-scoped: it lands in a future period rather than rewriting this
   * closed statement (BR-SP-005). The id in the path only says which statement
   * the operator was reviewing, and is still checked for tenant ownership.
   */
  adjustSettlement(
    id: number,
    payload: SettlementAdjustPayload,
    options: SettlementWriteOptions = {},
  ): Observable<SettlementAdjustResult | undefined> {
    return this.api.post<SettlementAdjustResult>(
      `${this.settlementsPath}/${id}/adjust`,
      payload,
      options,
    );
  }

  /**
   * Queues `ExportSettlementStatementJob` and answers **202 with a message
   * only** — no job id, no status route, no download, exactly like the
   * commission export.
   */
  startSettlementExport(
    payload: SettlementExportPayload,
    options: SettlementWriteOptions = {},
  ): Observable<void | undefined> {
    return this.api.post<void>(`${this.settlementsPath}/export`, payload, options);
  }

  // ------------------------------------------------------------------
  // Payouts — seven transitions over two permission keys
  // ------------------------------------------------------------------

  listPayouts(query: PayoutPageQuery = {}): Observable<Paginated<Payout> | undefined> {
    return this.api.get<Paginated<Payout>>(this.payoutsPath, {
      params: toQueryParams(payoutListParams(query)),
    });
  }

  showPayout(id: number): Observable<Payout | undefined> {
    return this.api.get<Payout>(`${this.payoutsPath}/${id}`);
  }

  /** PENDING → PROCESSING. No body: the idempotency key is minted server-side. */
  processPayout(id: number): Observable<Payout | undefined> {
    return this.transition(id, 'process');
  }

  /**
   * PROCESSING → PAID, with the evidence that the transfer happened.
   *
   * The reference is unique per tenant and provider, so reusing one is a
   * refusal rather than a silent overwrite.
   */
  recordPayoutPaid(
    id: number,
    payload: PayoutPaidPayload,
    options: SettlementWriteOptions = {},
  ): Observable<Payout | undefined> {
    return this.api.post<Payout>(`${this.payoutsPath}/${id}/paid`, payload, options);
  }

  failPayout(
    id: number,
    payload: PayoutFailPayload,
    options: SettlementWriteOptions = {},
  ): Observable<Payout | undefined> {
    return this.api.post<Payout>(`${this.payoutsPath}/${id}/fail`, payload, options);
  }

  /** FAILED → PENDING. The one transition with its own permission key. */
  retryPayout(id: number): Observable<Payout | undefined> {
    return this.transition(id, 'retry');
  }

  holdPayout(
    id: number,
    payload: PayoutHoldPayload,
    options: SettlementWriteOptions = {},
  ): Observable<Payout | undefined> {
    return this.api.post<Payout>(`${this.payoutsPath}/${id}/hold`, payload, options);
  }

  /** HELD → PENDING. No body. */
  releasePayout(id: number): Observable<Payout | undefined> {
    return this.transition(id, 'release');
  }

  cancelPayout(
    id: number,
    payload: PayoutCancelPayload = {},
    options: SettlementWriteOptions = {},
  ): Observable<Payout | undefined> {
    return this.api.post<Payout>(`${this.payoutsPath}/${id}/cancel`, payload, options);
  }

  // ------------------------------------------------------------------
  // Settlement settings — keyed by vendor
  // ------------------------------------------------------------------

  listSettings(
    query: SettlementSettingPageQuery = {},
  ): Observable<Paginated<SettlementSetting> | undefined> {
    return this.api.get<Paginated<SettlementSetting>>(this.settingsPath, {
      params: toQueryParams(settlementSettingListParams(query)),
    });
  }

  /** By **vendor** id, not by the setting's own id. 404 when unconfigured. */
  showSettingForVendor(vendorId: number): Observable<SettlementSetting | undefined> {
    return this.api.get<SettlementSetting>(`${this.settingsPath}/${vendorId}`);
  }

  /** One upsert for create and update alike, keyed on `vendor_id` in the body. */
  upsertSetting(
    payload: SettlementSettingPayload,
    options: SettlementWriteOptions = {},
  ): Observable<SettlementSetting | undefined> {
    return this.api.put<SettlementSetting>(this.settingsPath, payload, options);
  }

  private transition(id: number, action: string): Observable<Payout | undefined> {
    return this.api.post<Payout>(`${this.payoutsPath}/${id}/${action}`, undefined);
  }
}
