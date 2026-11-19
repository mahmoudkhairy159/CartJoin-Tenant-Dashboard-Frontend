import { Injectable, inject } from '@angular/core';
import { ApiClient } from '@core/api/api-client.service';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { CodStatement, CodStatementResult } from './cod-statement';

@Injectable({ providedIn: 'root' })
export class CodStatementsApiService {
  private readonly api = inject(ApiClient);
  private readonly path = 'shipping-providers/bosta/statements';

  preview(statement: CodStatement) {
    return this.api.post<CodStatementResult>(`${this.path}/preview`, statement, formWriteOptions());
  }

  import(statement: CodStatement) {
    return this.api.post<CodStatementResult>(this.path, statement, formWriteOptions());
  }

  recheck(batchId: number) {
    return this.api.post<CodStatementResult>(
      `${this.path}/${batchId}/recheck`,
      undefined,
      formWriteOptions(),
    );
  }
}
