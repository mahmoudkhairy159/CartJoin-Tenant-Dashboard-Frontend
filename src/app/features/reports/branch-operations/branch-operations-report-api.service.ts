import { Injectable, inject } from '@angular/core';

import { ApiClient } from '@core/api/api-client.service';
import { Paginated } from '@core/models/paginated.model';

export interface BranchOperationsRow {
  branch_id: number;
  name: string;
  status: number;
  status_label: string;
  orders_by_status: Record<string, number>;
  stock: { on_hand: number; reserved: number };
}

@Injectable({ providedIn: 'root' })
export class BranchOperationsReportApi {
  private readonly api = inject(ApiClient);

  list(page: number, perPage: number, branchId?: number | null) {
    return this.api.get<Paginated<BranchOperationsRow>>('reports/branch-operations', {
      params: { page, per_page: perPage, ...(branchId != null ? { branch_id: branchId } : {}) },
    });
  }
}
