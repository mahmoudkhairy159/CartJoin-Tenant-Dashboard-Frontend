import { SettlementLine } from '../models/settlement-line.model';
import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import {
  Payout,
  PayoutCancelPayload,
  PayoutEvidencePayload,
  PayoutFailPayload,
  PayoutHoldPayload,
  PayoutPaidPayload,
  PayoutProcessPayload,
  PayoutRecoveryPayload,
  Settlement,
  SettlementAdjustPayload,
  SettlementApprovePayload,
  SettlementDisputePayload,
  SettlementGeneratePayload,
  SettlementSetting,
  SettlementSettingPayload,
} from '@domain/models/settlement.model';
import {
  PayoutPageQuery,
  SettlementPageQuery,
  SettlementSettingPageQuery,
} from '../models/settlement-filters.model';
import { FinanceWriteService } from './finance-write.service';
import {
  payoutListParams,
  settlementListParams,
  settlementSettingListParams,
} from './settlement-query.util';

export interface SettlementGenerationRun {
  id: number;
  status: 'queued' | 'completed' | 'no_activity' | 'blocked' | 'failed';
  settlement_id: number | null;
  reason: string | null;
  blocking_source: { reason: string; source_id: number; from: string; to: string } | null;
}

export interface SettlementWriteOptions {
  context?: HttpContext;
  /** Identifies this incarnation of a payout action that can happen again after retry. */
  revision?: string | null;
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
  private readonly financeWrite = inject(FinanceWriteService);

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

  showSettlement(id: number): Observable<Settlement | undefined> {
    return this.api.get<Settlement>(`${this.settlementsPath}/${id}`);
  }

  listLines(id: number, page: number, perPage: number): Observable<Paginated<SettlementLine> | undefined> {
    return this.api.get<Paginated<SettlementLine>>(this.settlementsPath + '/' + id + '/lines', {
      params: toQueryParams({ page, per_page: perPage }),
    });
  }

  /** `undefined` means "no activity in that window", not a failure. */
  generateSettlement(
    payload: SettlementGeneratePayload,
    options: SettlementWriteOptions = {},
  ): Observable<Settlement | undefined> {
    return this.api.post<Settlement>(`${this.settlementsPath}/generate`, payload, options);
  }

  queueGeneration(payload: SettlementGeneratePayload, options: SettlementWriteOptions = {}): Observable<SettlementGenerationRun | undefined> {
    return this.api.post<SettlementGenerationRun>('settlement-generation-runs', payload, options);
  }

  generationRun(id: number): Observable<SettlementGenerationRun | undefined> {
    return this.api.get<SettlementGenerationRun>('settlement-generation-runs/' + id);
  }

  /** Answers the **payout** it created, or the one that already existed. */
  approveSettlement(
    id: number,
    payload: SettlementApprovePayload,
    options: SettlementWriteOptions = {},
  ): Observable<Payout | undefined> {
    return this.postFinance<Payout>(`${this.settlementsPath}/${id}/approve`, payload, options);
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
    payload: Omit<SettlementAdjustPayload, 'idempotency_key'>,
    options: SettlementWriteOptions = {},
  ): Observable<SettlementAdjustResult | undefined> {
    const path = `${this.settlementsPath}/${id}/adjust`;
    return this.financeWrite.run(path, payload, null, (key) =>
      this.api.post<SettlementAdjustResult>(path, { ...payload, idempotency_key: key }, options),
    );
  }

  // ------------------------------------------------------------------
  // Payouts
  // ------------------------------------------------------------------

  listPayouts(query: PayoutPageQuery = {}): Observable<Paginated<Payout> | undefined> {
    return this.api.get<Paginated<Payout>>(this.payoutsPath, {
      params: toQueryParams(payoutListParams(query)),
    });
  }

  showPayout(id: number): Observable<Payout | undefined> {
    return this.api.get<Payout>(`${this.payoutsPath}/${id}`);
  }

  processPayout(
    id: number,
    payload: PayoutProcessPayload,
    options: SettlementWriteOptions = {},
  ): Observable<Payout | undefined> {
    return this.transition(id, 'process', payload, options);
  }

  recordPayoutOutcomeUnknown(
    id: number,
    payload: PayoutHoldPayload,
    options: SettlementWriteOptions = {},
  ): Observable<Payout | undefined> {
    return this.transition(id, 'outcome-unknown', payload, options);
  }

  verifyPayoutEvidence(
    id: number,
    payload: PayoutEvidencePayload,
    options: SettlementWriteOptions = {},
  ): Observable<Payout | undefined> {
    return this.transition(id, 'verify-evidence', payload, options);
  }

  recordPayoutPaid(
    id: number,
    payload: PayoutPaidPayload,
    options: SettlementWriteOptions = {},
  ): Observable<Payout | undefined> {
    return this.transition(id, 'paid', payload, options);
  }

  failPayout(
    id: number,
    payload: PayoutFailPayload,
    options: SettlementWriteOptions = {},
  ): Observable<Payout | undefined> {
    return this.transition(id, 'fail', payload, options);
  }

  retryPayout(id: number, options: SettlementWriteOptions = {}): Observable<Payout | undefined> {
    return this.transition(id, 'retry', undefined, options);
  }

  recoverPayout(
    id: number,
    payload: PayoutRecoveryPayload,
    options: SettlementWriteOptions = {},
  ): Observable<Payout | undefined> {
    return this.transition(id, 'recover', payload, options);
  }

  holdPayout(
    id: number,
    payload: PayoutHoldPayload,
    options: SettlementWriteOptions = {},
  ): Observable<Payout | undefined> {
    return this.transition(id, 'hold', payload, options);
  }

  releasePayout(id: number, options: SettlementWriteOptions = {}): Observable<Payout | undefined> {
    return this.transition(id, 'release', undefined, options);
  }

  cancelPayout(
    id: number,
    payload: PayoutCancelPayload = {},
    options: SettlementWriteOptions = {},
  ): Observable<Payout | undefined> {
    return this.transition(id, 'cancel', payload, options);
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

  private transition(
    id: number,
    action: string,
    payload: unknown,
    options: SettlementWriteOptions,
  ): Observable<Payout | undefined> {
    return this.postFinance<Payout>(`${this.payoutsPath}/${id}/${action}`, payload, options);
  }

  private postFinance<T>(path: string, payload: unknown, options: SettlementWriteOptions) {
    return this.financeWrite.run(path, payload, options.revision ?? null, (key) =>
      this.api.post<T>(path, payload, {
        context: options.context,
        headers: { 'Idempotency-Key': key },
      }),
    );
  }
}
