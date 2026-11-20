import { Injectable, inject } from '@angular/core';
import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { PriceListMutationResult } from '@domain/models/price-list.model';
import { formWriteOptions } from '@shared/forms/form-write-options';
import {
  DraftPayload,
  PriceListCsvExport,
  PriceListCsvImport,
  PriceListDraftItems,
  PriceListPreview,
  PriceListPreviewRequest,
  PriceListTierWrite,
  PriceListVersion,
  PriceListVersions,
} from '../models/price-list-versions.model';

@Injectable({ providedIn: 'root' })
export class PriceListVersionsApiService {
  private readonly api = inject(ApiClient);

  create(payload: DraftPayload) {
    return this.api.post<PriceListVersion>('price-lists/drafts', payload, formWriteOptions());
  }

  versions(listId: number, page = 1, perPage = 15) {
    return this.api.get<PriceListVersions>(`price-lists/${listId}/versions`, {
      params: toQueryParams({ page, per_page: perPage }),
    });
  }

  versionOptions(listId: number, query: { search?: string; page?: number; per_page: number }) {
    return this.api.get<Paginated<DropdownOption>>(`price-lists/${listId}/versions/options`, {
      params: toQueryParams(query),
    });
  }

  openDraft(listId: number, expectedRevision: number) {
    return this.api.post<PriceListVersion>(
      this.draftPath(listId),
      { expected_revision: expectedRevision },
      formWriteOptions(),
    );
  }

  updateDraft(listId: number, payload: DraftPayload) {
    return this.api.put<PriceListMutationResult>(this.draftPath(listId), payload, formWriteOptions());
  }

  draftItems(listId: number, page: number, perPage: number) {
    return this.api.get<PriceListDraftItems>(`${this.draftPath(listId)}/items`, {
      params: toQueryParams({ page, per_page: perPage }),
    });
  }

  saveTier(listId: number, tier: PriceListTierWrite, expectedRevision: number) {
    return this.api.post<PriceListMutationResult>(
      `${this.draftPath(listId)}/items`,
      { items: [tier], expected_revision: expectedRevision },
      formWriteOptions(),
    );
  }

  removeTier(listId: number, itemId: number, expectedRevision: number) {
    return this.api.delete<PriceListMutationResult>(`${this.draftPath(listId)}/items/${itemId}`, {
      ...formWriteOptions(),
      params: toQueryParams({ expected_revision: expectedRevision }),
    });
  }

  publish(listId: number, expectedRevision: number, instant?: string) {
    return this.api.post<PriceListVersion>(
      `${this.draftPath(listId)}/publish`,
      { expected_revision: expectedRevision, ...(instant ? { activates_at: instant } : {}) },
      formWriteOptions(),
    );
  }

  rollback(listId: number, versionId: number, expectedRevision: number) {
    return this.api.post<PriceListVersion>(
      `price-lists/${listId}/versions/${versionId}/rollback`,
      { expected_revision: expectedRevision },
      formWriteOptions(),
    );
  }

  cancelSchedule(listId: number, versionId: number, expectedRevision: number) {
    return this.api.post<PriceListVersion>(
      `price-lists/${listId}/versions/${versionId}/cancel`,
      { expected_revision: expectedRevision },
      formWriteOptions(),
    );
  }

  preview(listId: number, payload: PriceListPreviewRequest) {
    return this.api.post<PriceListPreview>(`price-lists/${listId}/preview`, payload, formWriteOptions());
  }

  startImport(listId: number, file: File, expectedRevision: number) {
    const body = new FormData();
    body.append('file', file);
    body.append('expected_revision', String(expectedRevision));
    return this.api.post<PriceListCsvImport>(`${this.draftPath(listId)}/imports`, body, formWriteOptions());
  }

  importStatus(listId: number, jobId: string) {
    return this.api.get<PriceListCsvImport>(`${this.draftPath(listId)}/imports/${encodeURIComponent(jobId)}`);
  }

  applyImport(listId: number, jobId: string, expectedRevision: number) {
    return this.api.post<PriceListCsvImport>(
      `${this.draftPath(listId)}/imports/${encodeURIComponent(jobId)}/apply`,
      { expected_revision: expectedRevision },
      formWriteOptions(),
    );
  }

  startExport(listId: number, expectedRevision: number) {
    return this.api.post<PriceListCsvExport>(
      `${this.draftPath(listId)}/exports`,
      { expected_revision: expectedRevision },
      formWriteOptions(),
    );
  }

  exportStatus(listId: number, jobId: string) {
    return this.api.get<PriceListCsvExport>(`${this.draftPath(listId)}/exports/${encodeURIComponent(jobId)}`);
  }

  exportFile(listId: number, jobId: string) {
    return this.api.getBlob(`${this.draftPath(listId)}/exports/${encodeURIComponent(jobId)}/download`);
  }

  private draftPath(listId: number): string {
    return `price-lists/${listId}/draft`;
  }
}
