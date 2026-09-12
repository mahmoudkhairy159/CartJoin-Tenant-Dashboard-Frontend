import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import {
  CommissionAdjustment,
  CommissionAdjustmentPayload,
  CommissionCapturePayload,
  CommissionCaptureResult,
  CommissionExportPayload,
  CommissionPreviewPayload,
  CommissionPreviewResult,
  CommissionRule,
  CommissionRulePayload,
  OrderItemCommission,
} from '@domain/models/commission.model';
import {
  CommissionAdjustmentPageQuery,
  CommissionPageQuery,
  CommissionRulePageQuery,
} from '../models/commission-filters.model';
import {
  commissionAdjustmentListParams,
  commissionListParams,
  commissionRuleListParams,
} from './commission-query.util';

export interface CommissionWriteOptions {
  context?: HttpContext;
}

/**
 * Commissions, their rules and their manual adjustments, from
 * `Modules/Commission/routes/tenant-api.php`.
 *
 * Not a `CrudApiService`: the three resources here have three different
 * shapes. Rules are a full `apiResource` plus two lifecycle verbs; commissions
 * are read-only with a preview, a capture trigger and an export; adjustments
 * are index + store only, with no show, update or delete at all.
 *
 * **`commissions/preview` and `commissions/export` are declared before
 * `commissions/{commission}`** in the route file, so neither word is captured
 * as a numeric id. The paths here mirror that order of specificity.
 */
@Injectable({ providedIn: 'root' })
export class CommissionsApiService {
  private readonly api = inject(ApiClient);

  private readonly commissionsPath = 'commissions';
  private readonly rulesPath = 'commission-rules';
  private readonly adjustmentsPath = 'commission-adjustments';

  // ------------------------------------------------------------------
  // Captured commissions — `commission.show`
  // ------------------------------------------------------------------

  listCommissions(
    query: CommissionPageQuery = {},
  ): Observable<Paginated<OrderItemCommission> | undefined> {
    return this.api.get<Paginated<OrderItemCommission>>(this.commissionsPath, {
      params: toQueryParams(commissionListParams(query)),
    });
  }

  showCommission(id: number): Observable<OrderItemCommission | undefined> {
    return this.api.get<OrderItemCommission>(`${this.commissionsPath}/${id}`);
  }

  /**
   * A what-if against the live rule cascade. A `GET` with a body would be
   * unusual, so the payload goes out as query parameters — which is what the
   * controller's `$request->validate` reads either way.
   */
  preview(payload: CommissionPreviewPayload): Observable<CommissionPreviewResult | undefined> {
    return this.api.get<CommissionPreviewResult>(`${this.commissionsPath}/preview`, {
      params: toQueryParams({
        vendor_id: payload.vendor_id,
        amount: payload.amount,
        product_id: payload.product_id ?? undefined,
        category_id: payload.category_id ?? undefined,
        tax_amount: payload.tax_amount ?? undefined,
        quantity: payload.quantity ?? undefined,
        currency_id: payload.currency_id ?? undefined,
        shipping_share: payload.shipping_share ?? undefined,
      }),
    });
  }

  /**
   * Captures commissions for a **whole order**, not one line, and answers only
   * `{captured_count}`. Gated by `commission.manage`, not `commission.show`.
   *
   * An order belonging to another tenant answers 404, because the controller
   * verifies ownership before handing the id to a service that has no tenant
   * filter of its own.
   */
  capture(
    payload: CommissionCapturePayload,
    options: CommissionWriteOptions = {},
  ): Observable<CommissionCaptureResult | undefined> {
    return this.api.post<CommissionCaptureResult>(
      `${this.commissionsPath}/capture`,
      payload,
      options,
    );
  }

  /**
   * ⚠️ Queues `ExportVendorStatementJob` and answers **202 with a message
   * only** — no job id, no status route and no download. The file is prepared
   * in the background and does not arrive here, which is what the screen says.
   */
  startExport(
    payload: CommissionExportPayload,
    options: CommissionWriteOptions = {},
  ): Observable<void | undefined> {
    return this.api.post<void>(`${this.commissionsPath}/export`, payload, options);
  }

  // ------------------------------------------------------------------
  // Rules — every action is `commission.manage`, reads included
  // ------------------------------------------------------------------

  listRules(
    query: CommissionRulePageQuery = {},
  ): Observable<Paginated<CommissionRule> | undefined> {
    return this.api.get<Paginated<CommissionRule>>(this.rulesPath, {
      params: toQueryParams(commissionRuleListParams(query)),
    });
  }

  showRule(id: number): Observable<CommissionRule | undefined> {
    return this.api.get<CommissionRule>(`${this.rulesPath}/${id}`);
  }

  createRule(
    payload: CommissionRulePayload,
    options: CommissionWriteOptions = {},
  ): Observable<CommissionRule | undefined> {
    return this.api.post<CommissionRule>(this.rulesPath, payload, options);
  }

  updateRule(
    id: number,
    payload: CommissionRulePayload,
    options: CommissionWriteOptions = {},
  ): Observable<CommissionRule | undefined> {
    return this.api.put<CommissionRule>(`${this.rulesPath}/${id}`, payload, options);
  }

  deleteRule(id: number): Observable<void | undefined> {
    return this.api.delete<void>(`${this.rulesPath}/${id}`);
  }

  /** Both answer the updated rule, so callers need no re-read. */
  activateRule(id: number): Observable<CommissionRule | undefined> {
    return this.api.post<CommissionRule>(`${this.rulesPath}/${id}/activate`, undefined);
  }

  deactivateRule(id: number): Observable<CommissionRule | undefined> {
    return this.api.post<CommissionRule>(`${this.rulesPath}/${id}/deactivate`, undefined);
  }

  // ------------------------------------------------------------------
  // Manual adjustments — read with `commission.show`, write with `commission.adjust`
  // ------------------------------------------------------------------

  listAdjustments(
    query: CommissionAdjustmentPageQuery = {},
  ): Observable<Paginated<CommissionAdjustment> | undefined> {
    return this.api.get<Paginated<CommissionAdjustment>>(this.adjustmentsPath, {
      params: toQueryParams(commissionAdjustmentListParams(query)),
    });
  }

  /**
   * There is no show, update or delete: an adjustment is an immutable ledger
   * entry, and a mistake is corrected by writing its opposite.
   */
  createAdjustment(
    payload: CommissionAdjustmentPayload,
    options: CommissionWriteOptions = {},
  ): Observable<CommissionAdjustment | undefined> {
    return this.api.post<CommissionAdjustment>(this.adjustmentsPath, payload, options);
  }
}
