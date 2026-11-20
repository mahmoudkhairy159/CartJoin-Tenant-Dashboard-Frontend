import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { QueryParamValue, toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import {
  ExportJobDispatch,
  ExportJobStatus,
  ExportJobStatusResponse,
} from '@domain/models/export-job.model';
import {
  LOYALTY_EXPORT_REPORT_TYPES,
  LoyaltyAccount,
  LoyaltyAccountDetail,
  LoyaltyAccountSuspendPayload,
  LoyaltyAdjustment,
  LoyaltyAdjustmentDecisionPayload,
  LoyaltyAdjustmentPayload,
  LoyaltyAging,
  LoyaltyEngagement,
  LoyaltyExportDispatch,
  LoyaltyExportPayload,
  LoyaltyExportStatusResponse,
  LoyaltyLiability,
  LoyaltyProgram,
  LoyaltyProgramPayload,
  LoyaltyProgramVersion,
  LoyaltyProgramVersionPayload,
  LoyaltyReconciliation,
  LoyaltyTier,
  LoyaltyTierDetail,
  LoyaltyTierPayload,
  LoyaltyWindDownPayload,
} from '@domain/models/loyalty.model';
import { newIdempotencyKey } from '@shared/utils/idempotency';
import { withRequestedPageSize } from '@shared/utils/list-query';
import {
  LoyaltyAccountPageQuery,
  LoyaltyAdjustmentPageQuery,
  LoyaltyPlainPageQuery,
} from '../models/loyalty-filters.model';
import {
  LOYALTY_PAGE_SIZE,
  loyaltyAccountListParams,
  loyaltyAdjustmentListParams,
  loyaltyPlainListParams,
} from './loyalty-query.util';

export interface OrderRewardWork {
  order_id: number;
  attempts: number;
  needs_attention: boolean;
  next_retry_at: string | null;
  updated_at: string;
}

export interface LoyaltyWriteOptions {
  context?: HttpContext;
}

/** One acknowledgement shape covers most of this module's writes. */
export interface LoyaltyAck {
  public_id: string;
  status?: string;
  version_number?: number;
}

/**
 * The loyalty programme, from `Modules/Loyalty/routes/tenant-api.php`.
 *
 * Three module-wide behaviours this service exists to absorb:
 *
 * - **Every list omits `per_page` from its pagination block** and returns raw
 *   Eloquent models under `items`. `withRequestedPageSize` restores the size
 *   the caller asked for, so the pager's selector does not jump on the last
 *   page.
 * - **Most writes answer an acknowledgement, not the record** — usually
 *   `{public_id}` and sometimes a `status` key string. Callers that need the
 *   updated row re-read it.
 * - **Two show routes answer `{}` with a 200 instead of 404** — accounts and
 *   exports. `isMissingAccount` and the export's absent `public_id` are how
 *   that is detected.
 *
 * ⚠️ **`LoyaltyException` has no renderer**, so a domain refusal — including
 * "no loyalty program exists for this store" — arrives as a generic **500**
 * rather than the 422 it declares. Callers cannot tell a business rule from a
 * broken server, and the screens say as much rather than guessing. Recorded in
 * `tenant-dashboard-frontend-documentation/backend-patches/`.
 */
@Injectable({ providedIn: 'root' })
export class LoyaltyApiService {
  private readonly api = inject(ApiClient);

  orderRewardWork(): Observable<OrderRewardWork[] | undefined> {
    return this.api.get<OrderRewardWork[]>('loyalty/order-rewards');
  }

  retryOrderRewards(orderId: number, reason: string): Observable<{ queued: boolean } | undefined> {
    return this.api.post<{ queued: boolean }>(`loyalty/order-rewards/${orderId}/retry`, { reason });
  }

  private readonly programPath = 'loyalty/program';
  private readonly tiersPath = 'loyalty/tiers';
  private readonly accountsPath = 'loyalty/accounts';
  private readonly adjustmentsPath = 'loyalty/adjustments';

  // ------------------------------------------------------------------
  // Program
  // ------------------------------------------------------------------

  /** 500 when the store has no program at all — see the class note. */
  showProgram(): Observable<LoyaltyProgram | undefined> {
    return this.api.get<LoyaltyProgram>(this.programPath);
  }

  /** An **upsert**: it creates the program when none exists. Answers `{public_id}`. */
  updateProgram(
    payload: LoyaltyProgramPayload,
    options: LoyaltyWriteOptions = {},
  ): Observable<LoyaltyAck | undefined> {
    return this.api.put<LoyaltyAck>(this.programPath, payload, options);
  }

  // ------------------------------------------------------------------
  // Program versions
  // ------------------------------------------------------------------

  listVersions(
    query: LoyaltyPlainPageQuery = {},
  ): Observable<Paginated<LoyaltyProgramVersion> | undefined> {
    return this.pagedGet<LoyaltyProgramVersion>(
      `${this.programPath}/versions`,
      loyaltyPlainListParams(query),
      query.per_page,
    );
  }

  /**
   * ⚠️ Answers only `{public_id, version_number}` — the rules themselves are
   * not readable one at a time. The list row is the only place they appear, so
   * no screen calls this.
   */
  showVersion(publicId: string): Observable<LoyaltyAck | undefined> {
    return this.api.get<LoyaltyAck>(`${this.programPath}/versions/${publicId}`);
  }

  /** Creates a **draft**; it does not go live until it is activated. */
  createVersion(
    payload: LoyaltyProgramVersionPayload,
    options: LoyaltyWriteOptions = {},
  ): Observable<LoyaltyAck | undefined> {
    return this.api.post<LoyaltyAck>(`${this.programPath}/versions`, payload, options);
  }

  /** Gated by `program.activate`, not by `program.manage`. */
  activateVersion(publicId: string): Observable<LoyaltyAck | undefined> {
    return this.api.post<LoyaltyAck>(
      `${this.programPath}/versions/${publicId}/activate`,
      undefined,
    );
  }

  // ------------------------------------------------------------------
  // Program lifecycle — all four share `program.activate`
  // ------------------------------------------------------------------

  pauseProgram(): Observable<LoyaltyAck | undefined> {
    return this.api.post<LoyaltyAck>(`${this.programPath}/pause`, undefined);
  }

  resumeProgram(): Observable<LoyaltyAck | undefined> {
    return this.api.post<LoyaltyAck>(`${this.programPath}/resume`, undefined);
  }

  /** The only lifecycle route with a body: what happens to outstanding points. */
  windDownProgram(
    payload: LoyaltyWindDownPayload,
    options: LoyaltyWriteOptions = {},
  ): Observable<LoyaltyAck | undefined> {
    return this.api.post<LoyaltyAck>(`${this.programPath}/wind-down`, payload, options);
  }

  deactivateProgram(): Observable<LoyaltyAck | undefined> {
    return this.api.post<LoyaltyAck>(`${this.programPath}/deactivate`, undefined);
  }

  // ------------------------------------------------------------------
  // Tiers
  // ------------------------------------------------------------------

  /** Ordered by `sort_order`; the `$filters` argument is never read. */
  listTiers(query: LoyaltyPlainPageQuery = {}): Observable<Paginated<LoyaltyTier> | undefined> {
    return this.pagedGet<LoyaltyTier>(
      this.tiersPath,
      loyaltyPlainListParams(query),
      query.per_page,
    );
  }

  showTier(publicId: string): Observable<LoyaltyTierDetail | undefined> {
    return this.api.get<LoyaltyTierDetail>(`${this.tiersPath}/${publicId}`);
  }

  createTier(
    payload: LoyaltyTierPayload,
    options: LoyaltyWriteOptions = {},
  ): Observable<LoyaltyAck | undefined> {
    return this.api.post<LoyaltyAck>(this.tiersPath, payload, options);
  }

  updateTier(
    publicId: string,
    payload: LoyaltyTierPayload,
    options: LoyaltyWriteOptions = {},
  ): Observable<LoyaltyAck | undefined> {
    return this.api.put<LoyaltyAck>(`${this.tiersPath}/${publicId}`, payload, options);
  }

  /** There is no delete: a tier is deactivated, never removed. */
  deactivateTier(publicId: string): Observable<LoyaltyAck | undefined> {
    return this.api.post<LoyaltyAck>(`${this.tiersPath}/${publicId}/deactivate`, undefined);
  }

  // ------------------------------------------------------------------
  // Accounts
  // ------------------------------------------------------------------

  listAccounts(
    query: LoyaltyAccountPageQuery = {},
  ): Observable<Paginated<LoyaltyAccount> | undefined> {
    return this.pagedGet<LoyaltyAccount>(
      this.accountsPath,
      loyaltyAccountListParams(query),
      query.per_page,
    );
  }

  /** Answers `{}` with a 200 for an unknown account — never a 404. */
  showAccount(publicId: string): Observable<LoyaltyAccountDetail | undefined> {
    return this.api.get<LoyaltyAccountDetail>(`${this.accountsPath}/${publicId}`);
  }

  suspendAccount(
    publicId: string,
    payload: LoyaltyAccountSuspendPayload,
    options: LoyaltyWriteOptions = {},
  ): Observable<LoyaltyAck | undefined> {
    return this.api.post<LoyaltyAck>(`${this.accountsPath}/${publicId}/suspend`, payload, options);
  }

  resumeAccount(publicId: string): Observable<LoyaltyAck | undefined> {
    return this.api.post<LoyaltyAck>(`${this.accountsPath}/${publicId}/resume`, undefined);
  }

  // ------------------------------------------------------------------
  // Adjustments — maker-checker
  // ------------------------------------------------------------------

  /** Gated by `accounts.adjust`: proposing one and reading the queue are one grant. */
  listAdjustments(
    query: LoyaltyAdjustmentPageQuery = {},
  ): Observable<Paginated<LoyaltyAdjustment> | undefined> {
    return this.pagedGet<LoyaltyAdjustment>(
      this.adjustmentsPath,
      loyaltyAdjustmentListParams(query),
      query.per_page,
    );
  }

  /**
   * Proposes an adjustment against one account.
   *
   * The idempotency key is enforced by a unique index: replaying it returns
   * the original request, while replaying it against a different account or
   * point value is a conflict. One is generated when the caller supplies none.
   */
  submitAdjustment(
    accountPublicId: string,
    payload: LoyaltyAdjustmentPayload,
    options: LoyaltyWriteOptions = {},
  ): Observable<LoyaltyAck | undefined> {
    return this.api.post<LoyaltyAck>(
      `${this.accountsPath}/${accountPublicId}/adjustments`,
      { ...payload, idempotency_key: payload.idempotency_key ?? newIdempotencyKey() },
      options,
    );
  }

  /**
   * Approves a pending request.
   *
   * Requires the operator's own password as a step-up check, and refuses
   * self-approval — the maker may not be the checker.
   */
  approveAdjustment(
    publicId: string,
    payload: LoyaltyAdjustmentDecisionPayload,
    options: LoyaltyWriteOptions = {},
  ): Observable<LoyaltyAck | undefined> {
    return this.api.post<LoyaltyAck>(
      `${this.adjustmentsPath}/${publicId}/approve`,
      payload,
      options,
    );
  }

  rejectAdjustment(
    publicId: string,
    payload: LoyaltyAdjustmentDecisionPayload,
    options: LoyaltyWriteOptions = {},
  ): Observable<LoyaltyAck | undefined> {
    return this.api.post<LoyaltyAck>(
      `${this.adjustmentsPath}/${publicId}/reject`,
      payload,
      options,
    );
  }

  // ------------------------------------------------------------------
  // Reports
  // ------------------------------------------------------------------

  liability(): Observable<LoyaltyLiability | undefined> {
    return this.api.get<LoyaltyLiability>('loyalty/liability');
  }

  aging(): Observable<LoyaltyAging | undefined> {
    return this.api.get<LoyaltyAging>('loyalty/reports/aging');
  }

  engagement(): Observable<LoyaltyEngagement | undefined> {
    return this.api.get<LoyaltyEngagement>('loyalty/reports/engagement');
  }

  /**
   * ⚠️ **A `GET` that writes.** `reconcileTenant` walks every account, records
   * a mismatch row for each drift and resolves risk alerts that no longer
   * drift. It is never called on page load — only from an explicit, confirmed
   * action.
   */
  runReconciliation(): Observable<LoyaltyReconciliation | undefined> {
    return this.api.post<LoyaltyReconciliation>('loyalty/reconciliation', {});
  }

  latestReconciliation(): Observable<LoyaltyReconciliation | undefined> {
    return this.api.get<LoyaltyReconciliation>('loyalty/reconciliation');
  }

  // ------------------------------------------------------------------
  // Exports — the one complete async flow on this surface
  // ------------------------------------------------------------------

  /**
   * Queues an export and answers `202 {public_id, status}`.
   *
   * The shared `ExportButtonComponent` is deliberately not used: its contract
   * needs `job_id`, `estimated_count`, `requested_at` and `completed_at`, and
   * this module returns none of them. Adapting would mean inventing three
   * fields, so the feature drives its own poll instead.
   */
  startExport(
    payload: LoyaltyExportPayload,
    options: LoyaltyWriteOptions = {},
  ): Observable<LoyaltyExportDispatch | undefined> {
    return this.api.post<LoyaltyExportDispatch>('loyalty/exports', payload, options);
  }

  /** `download_available` already folds in "completed and not expired". */
  showExport(publicId: string): Observable<LoyaltyExportStatusResponse | undefined> {
    return this.api.get<LoyaltyExportStatusResponse>(`loyalty/exports/${publicId}`);
  }

  /** Streams a CSV; the bearer token is an interceptor, so it must be fetched. */
  downloadExport(publicId: string): Observable<Blob> {
    return this.api.getBlob(`loyalty/exports/${publicId}/download`);
  }

  // ------------------------------------------------------------------
  // Accounts list export — the shared export button's three-call contract
  // ------------------------------------------------------------------

  /**
   * `POST /loyalty/exports` with `report_type: 2` (accounts), adapted to the
   * shared button's {@link ExportJobDispatch}: `public_id` becomes `job_id`,
   * the lowercase key string becomes the enum NAME, and `estimated_count` is
   * `0` because this module never estimates.
   *
   * The list's `status` and `tier_id` are sent as `filters` — the request
   * accepts them and the row records them — but `GenerateLoyaltyExportJob`
   * reads none of them: the file is always every account in the store. The
   * screen says so next to the button.
   */
  startAccountsExport(
    query: LoyaltyAccountPageQuery = {},
  ): Observable<ExportJobDispatch | undefined> {
    const filters: Record<string, unknown> = {};
    if (query.status !== undefined) {
      filters['status'] = query.status;
    }
    if (query.tier_id !== undefined) {
      filters['tier_id'] = query.tier_id;
    }

    return this.startExport({
      report_type: LOYALTY_EXPORT_REPORT_TYPES.ACCOUNTS,
      ...(Object.keys(filters).length > 0 ? { filters } : {}),
    }).pipe(map(toExportJobDispatch));
  }

  /**
   * `GET /loyalty/exports/{export}` adapted to {@link ExportJobStatusResponse}.
   *
   * `{}` (the module's "not found") resolves to `undefined` so the poll ends in
   * the failed state rather than dereferencing a missing id. A completed export
   * whose `download_available` is `false` has expired, so it is reported as
   * `EXPIRED` and the button never offers a dead download link.
   */
  exportStatus(publicId: string): Observable<ExportJobStatusResponse | undefined> {
    return this.showExport(publicId).pipe(map(toExportJobStatusResponse));
  }

  /**
   * Every list in this module shares one shape and one omission, so the
   * page-size restoration lives here rather than in nine call sites.
   */
  private pagedGet<T>(
    path: string,
    params: Record<string, QueryParamValue>,
    requestedPageSize: number | undefined,
  ): Observable<Paginated<T> | undefined> {
    const perPage = requestedPageSize ?? LOYALTY_PAGE_SIZE;

    return this.api
      .get<Paginated<T>>(path, { params: toQueryParams(params) })
      .pipe(map((page) => withRequestedPageSize(page, perPage)));
  }
}

function toExportJobDispatch(
  dispatch: LoyaltyExportDispatch | undefined,
): ExportJobDispatch | undefined {
  if (!dispatch?.public_id) {
    return undefined;
  }
  return {
    job_id: dispatch.public_id,
    status: toExportJobStatus(dispatch.status) ?? 'QUEUED',
    estimated_count: 0,
  };
}

function toExportJobStatusResponse(
  response: LoyaltyExportStatusResponse | undefined,
): ExportJobStatusResponse | undefined {
  if (!response?.public_id) {
    return undefined;
  }
  const status = toExportJobStatus(response.status) ?? 'QUEUED';
  const expired = status === 'COMPLETED' && response.download_available === false;

  return {
    job_id: response.public_id,
    status: expired ? 'EXPIRED' : status,
    requested_at: '',
    completed_at: null,
    expires_at: response.expires_at ?? undefined,
    row_count: response.row_count ?? undefined,
  };
}

/** `queued` -> `QUEUED`; anything the shared model does not know is `null`. */
function toExportJobStatus(key: string | undefined): ExportJobStatus | null {
  const name = key?.toUpperCase();
  return name === 'QUEUED' ||
    name === 'PROCESSING' ||
    name === 'COMPLETED' ||
    name === 'FAILED' ||
    name === 'EXPIRED'
    ? name
    : null;
}
