import { MoneyPipe } from '@shared/pipes/money.pipe';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  linkedSignal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize, Subscription } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { numericRouteId } from '@shared/utils/route-params';
import { BostaStatementRow, BOSTA_STATEMENT_COLUMNS, readBostaStatement } from './bosta-statement';
import { injectCodReconciliationScope } from './cod-reconciliation-scope';
import { CodStatementsComponent } from './cod-statements.component';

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
  imports: [MoneyPipe,
    LoadingBlockComponent,
    ActionButtonComponent,
    CodStatementsComponent,
    EntityCardComponent,
    EntityLinkComponent,
    TranslatePipe,
  ],
  templateUrl: './cod-remittances.component.html',
  styleUrl: './cod-remittances.component.scss',
})
export class CodRemittancesComponent {
  private readonly api = inject(ApiClient);
  private readonly destroyRef = inject(DestroyRef);
  private readonly path = 'shipping-providers/bosta/remittances';
  private readonly scope = injectCodReconciliationScope();
  private readonly route = inject(ActivatedRoute);
  private read?: Subscription;
  private write?: Subscription;
  private selectedFile = 0;

  readonly columns = BOSTA_STATEMENT_COLUMNS;
  readonly fileName = linkedSignal({ source: this.scope, computation: (): string | null => null });
  readonly page = linkedSignal({
    source: this.scope,
    computation: (): RemittancePage | null => null,
  });
  readonly rows = linkedSignal({ source: this.scope, computation: (): BostaStatementRow[] => [] });
  readonly bindingId = linkedSignal({ source: this.scope, computation: (): number | null => null });
  readonly selectedLine = linkedSignal({
    source: this.scope,
    computation: () => numericRouteId(this.route.snapshot.queryParamMap.get('line')),
  });
  readonly busy = linkedSignal({ source: this.scope, computation: () => false });
  readonly loading = linkedSignal({ source: this.scope, computation: () => false });
  readonly error = linkedSignal({ source: this.scope, computation: (): string | null => null });
  readonly imported = linkedSignal({ source: this.scope, computation: (): number | null => null });

  constructor() {
    effect((onCleanup) => {
      if (!this.scope()) return;
      untracked(() => this.load());
      onCleanup(() => {
        this.selectedFile++;
        this.read?.unsubscribe();
        this.write?.unsubscribe();
      });
    });
  }

  async chooseFile(event: Event): Promise<void> {
    const scope = this.scope();
    if (!scope) return;
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    const selected = ++this.selectedFile;
    const current = () => this.selectedFile === selected && this.scope() === scope;
    this.fileName.set(null);
    this.rows.set([]);
    this.error.set(null);
    this.imported.set(null);

    if (!file) return;
    try {
      if (file.size > 128 * 1024) {
        throw new Error('Statement exceeds the size limit');
      }
      const rows = readBostaStatement(await file.text());
      if (current()) {
        this.fileName.set(file.name);
        this.rows.set(rows);
      }
    } catch {
      if (current()) this.error.set('codRemittances.invalidFile');
    }
  }

  selectBinding(event: Event): void {
    const id = Number((event.target as HTMLSelectElement).value);
    this.bindingId.set(this.page()?.bindings.some((binding) => binding.id === id) ? id : null);
  }

  load(page = 1): void {
    const scope = this.scope();
    if (!scope || this.loading()) return;
    this.loading.set(true);
    this.read = this.api
      .get<RemittancePage>(this.path, {
        params: toQueryParams({ page, per_page: 20, id: this.selectedLine() ?? undefined }),
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          if (scope === this.scope()) this.loading.set(false);
        }),
      )
      .subscribe({
        next: (data) => {
          if (scope !== this.scope() || !data) return;
          this.page.set(data);
          if (data.bindings.length === 1) {
            this.bindingId.set(data.bindings[0]!.id);
          } else if (!data.bindings.some((binding) => binding.id === this.bindingId())) {
            this.bindingId.set(null);
          }
        },
        error: (error: ApiError) => {
          if (scope === this.scope()) this.error.set(error.message || 'errors.generic');
        },
      });
  }

  importStatement(): void {
    const scope = this.scope();
    const bindingId = this.bindingId();
    if (!scope || this.busy() || bindingId === null || this.rows().length === 0) return;
    this.error.set(null);
    this.imported.set(null);
    this.busy.set(true);
    this.write = this.api
      .post<RemittanceLine[]>(
        this.path,
        { binding_id: bindingId, rows: this.rows() },
        formWriteOptions(),
      )
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          if (scope === this.scope()) this.busy.set(false);
        }),
      )
      .subscribe({
        next: (rows) => {
          if (scope !== this.scope()) return;
          this.imported.set(rows?.length ?? 0);
          this.rows.set([]);
          this.selectedLine.set(null);
          this.load();
        },
        error: (error: ApiError) => {
          if (scope === this.scope()) this.error.set(error.message || 'errors.generic');
        },
      });
  }

  retry(id: number): void {
    const scope = this.scope();
    if (
      !scope ||
      this.busy() ||
      !this.page()?.items.some((line) => line.id === id && line.status === 'attention')
    )
      return;
    this.error.set(null);
    this.busy.set(true);
    this.write = this.api
      .post<RemittanceLine>(`${this.path}/${id}/retry`, {}, formWriteOptions())
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          if (scope === this.scope()) this.busy.set(false);
        }),
      )
      .subscribe({
        next: () => {
          if (scope === this.scope()) this.load(this.page()?.pagination.current_page ?? 1);
        },
        error: (error: ApiError) => {
          if (scope === this.scope()) this.error.set(error.message || 'errors.generic');
        },
      });
  }

  showAll(): void {
    this.selectedLine.set(null);
    this.load();
  }
}
