import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';

/**
 * One row of `GET /import-templates` (`ImportTemplateController::index`, which
 * builds the array inline — there is no Resource class to mirror).
 */
export interface ImportTemplate {
  key: string;
  name: string;
  filename: string;
  /**
   * The backend's own `route()` URL. It is **not** navigable from the browser:
   * the download route sits behind `auth:tenant-api`, so a plain anchor would
   * send no bearer token and come back 401. Kept because the payload carries it,
   * but {@link ImportTemplatesApiService.download} is the only correct fetch.
   */
  download_url: string;
}

/**
 * `GET /import-templates` and `GET /import-templates/{key}` — verified against
 * `Modules/Core/routes/tenant-api.php:47-50` and `Tenant\ImportTemplateController`.
 *
 * The list is a plain array under `data` (no pagination envelope), and the
 * download streams an `.xlsx` binary. Both are gated on `import-templates.show`.
 * An unknown key returns 404, as does a key whose file is missing from
 * `public/import-templates/` — a deployment gap the UI has to survive.
 */
@Injectable({ providedIn: 'root' })
export class ImportTemplatesApiService {
  private readonly resourcePath = 'import-templates';

  private readonly api = inject(ApiClient);

  all(): Observable<readonly ImportTemplate[] | undefined> {
    return this.api.get<readonly ImportTemplate[]>(this.resourcePath);
  }

  download(key: string): Observable<Blob> {
    return this.api.getBlob(`${this.resourcePath}/${encodeURIComponent(key)}`);
  }
}
