import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { numericRouteId } from '@shared/utils/route-params';
import { BostaStatementRow, BOSTA_STATEMENT_COLUMNS, readBostaStatement } from './bosta-statement';

interface RemittanceLine extends BostaStatementRow {
  id: number;
  order_id: number | null;
  status: 'matched' | 'attention';
  review_reason: string | null;
}

interface RemittancePage extends Paginated<RemittanceLine> {
  bindings: { id: number; active: boolean }[];
}

@Component({
  selector: 'app-cod-remittances',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ActionButtonComponent, EntityCardComponent, EntityLinkComponent, TranslatePipe],
  templateUrl: './cod-remittances.component.html',
})
export class CodRemittancesComponent {
  private readonly api = inject(ApiClient);
  private readonly destroyRef = inject(DestroyRef);
  private readonly path = 'shipping-providers/bosta/remittances';
  private selectedFile = 0;

  readonly header = BOSTA_STATEMENT_COLUMNS.join(',');
  readonly page = signal<RemittancePage | null>(null);
  readonly rows = signal<BostaStatementRow[]>([]);
  readonly bindingId = signal<number | null>(null);
  readonly selectedLine = signal(numericRouteId(inject(ActivatedRoute).snapshot.queryParamMap.get('line')));
  readonly busy = signal(false);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly imported = signal<number | null>(null);

  constructor() {
    this.load();
  }

  async chooseFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    const selected = ++this.selectedFile;
    this.rows.set([]);
    this.error.set(null);
    this.imported.set(null);

    if (!file) return;
    try {
      if (file.size > 128 * 1024) {
        throw new Error('Statement exceeds the size limit');
      }
      const rows = readBostaStatement(await file.text());
      if (this.selectedFile === selected) this.rows.set(rows);
    } catch {
      if (this.selectedFile === selected) this.error.set('codRemittances.invalidFile');
    }
  }

  selectBinding(event: Event): void {
    const id = Number((event.target as HTMLSelectElement).value);
    this.bindingId.set(this.page()?.bindings.some((binding) => binding.id === id) ? id : null);
  }

  load(page = 1): void {
    if (this.loading()) return;
    this.loading.set(true);
    this.api.get<RemittancePage>(this.path, {
      params: toQueryParams({ page, per_page: 20, id: this.selectedLine() ?? undefined }),
    })
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.loading.set(false)))
      .subscribe({
        next: (data) => {
          if (!data) return;
          this.page.set(data);
          if (data.bindings.length === 1) {
            this.bindingId.set(data.bindings[0]!.id);
          } else if (!data.bindings.some((binding) => binding.id === this.bindingId())) {
            this.bindingId.set(null);
          }
        },
        error: (error: ApiError) => this.error.set(error.message || 'errors.generic'),
      });
  }

  importStatement(): void {
    const bindingId = this.bindingId();
    if (this.busy() || bindingId === null || this.rows().length === 0) return;
    this.error.set(null);
    this.imported.set(null);
    this.busy.set(true);
    this.api.post<RemittanceLine[]>(this.path, { binding_id: bindingId, rows: this.rows() }, formWriteOptions())
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.busy.set(false)))
      .subscribe({
        next: (rows) => {
          this.imported.set(rows?.length ?? 0);
          this.rows.set([]);
          this.selectedLine.set(null);
          this.load();
        },
        error: (error: ApiError) => this.error.set(error.message || 'errors.generic'),
      });
  }

  retry(id: number): void {
    if (this.busy()) return;
    this.error.set(null);
    this.busy.set(true);
    this.api.post<RemittanceLine>(`${this.path}/${id}/retry`, {}, formWriteOptions())
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.busy.set(false)))
      .subscribe({
        next: () => this.load(this.page()?.pagination.current_page ?? 1),
        error: (error: ApiError) => this.error.set(error.message || 'errors.generic'),
      });
  }

  showAll(): void {
    this.selectedLine.set(null);
    this.load();
  }
}
