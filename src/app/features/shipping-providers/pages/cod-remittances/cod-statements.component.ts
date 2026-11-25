import { MoneyPipe } from '@shared/pipes/money.pipe';
import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  linkedSignal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { ApiError } from '@core/models/api-error.model';
import { PAYMENT_PERMISSIONS } from '@features/payments/payments.permissions';
import { TranslatePipe } from '@ngx-translate/core';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { finalize, Subscription } from 'rxjs';
import {
  COD_STATEMENT_COLUMNS,
  CodStatement,
  CodStatementResult,
  readCodStatement,
} from './cod-statement';
import { CodStatementsApiService } from './cod-statements-api.service';
import { injectCodReconciliationScope } from './cod-reconciliation-scope';

@Component({
  selector: 'app-cod-statements',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MoneyPipe,
    ActionButtonComponent,
    EntityCardComponent,
    EntityLinkComponent,
    NgTemplateOutlet,
    RouterLink,
    TranslatePipe,
  ],
  templateUrl: './cod-statements.component.html',
  styleUrl: './cod-remittances.component.scss',
})
export class CodStatementsComponent {
  private readonly api = inject(CodStatementsApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly session = inject(SessionStore);
  private readonly permissions = inject(PermissionService);
  private readonly scope = injectCodReconciliationScope();
  private work?: Subscription;
  private selection = 0;

  readonly columns = COD_STATEMENT_COLUMNS;
  readonly fileName = linkedSignal({ source: this.scope, computation: (): string | null => null });
  readonly statement = linkedSignal({
    source: this.scope,
    computation: (): CodStatement | null => null,
  });
  readonly result = linkedSignal({
    source: this.scope,
    computation: (): CodStatementResult | null => null,
  });
  readonly rechecked = linkedSignal({ source: this.scope, computation: () => false });
  readonly busy = linkedSignal({ source: this.scope, computation: () => false });
  readonly reading = linkedSignal({ source: this.scope, computation: () => false });
  readonly error = linkedSignal({ source: this.scope, computation: (): string | null => null });
  readonly errors = linkedSignal({ source: this.scope, computation: (): readonly string[] => [] });
  readonly canReadPayments = computed(() =>
    this.permissions.has(this.session.tenantAdmin()?.role, PAYMENT_PERMISSIONS.show),
  );
  readonly canImport = computed(
    () =>
      !this.busy() &&
      this.scope() !== null &&
      this.statement() !== null &&
      this.result()?.batch_id === null,
  );
  readonly reasonSummary = computed(() => {
    const reasons = new Map<string, number>();
    for (const entry of this.result()?.reviews ?? []) {
      reasons.set(entry.reason, (reasons.get(entry.reason) ?? 0) + 1);
    }
    return [...reasons].sort(([a], [b]) => a.localeCompare(b));
  });
  readonly withLineExceptions = computed(() =>
    this.result()?.rows.some((line) => line.reason !== null),
  );

  constructor() {
    effect((onCleanup) => {
      this.scope();
      onCleanup(() => this.work?.unsubscribe());
    });
  }

  async chooseFile(file: File | undefined): Promise<void> {
    const scope = this.scope();
    this.resetSelection();
    if (!file || scope === null) return;

    const selection = this.selection;
    const current = () => selection === this.selection && scope === this.scope();
    this.reading.set(true);
    try {
      if (file.size > 128 * 1024) throw new Error('Statement exceeds the size limit');
      const statement = readCodStatement(await file.text());
      if (current()) {
        this.fileName.set(file.name);
        this.statement.set(statement);
      }
    } catch {
      if (current()) this.error.set('codStatements.invalidFile');
    } finally {
      if (current()) this.reading.set(false);
    }
  }

  preview(): void {
    const statement = this.statement();
    if (this.busy() || !statement || this.scope() === null) return;
    this.result.set(null);
    this.rechecked.set(false);
    this.submit(this.api.preview(statement));
  }

  importStatement(): void {
    const statement = this.statement();
    if (!statement || !this.canImport()) return;
    this.submit(this.api.import(statement));
  }

  recheck(): void {
    const result = this.result();
    if (
      !result ||
      result.batch_id === null ||
      !result.recheck_available ||
      this.busy() ||
      this.scope() === null
    )
      return;
    this.submit(this.api.recheck(result.batch_id), true);
  }

  reasonKey(reason: string): string {
    return 'codStatements.reason.' + reason;
  }

  private resetSelection(): void {
    this.selection++;
    this.work?.unsubscribe();
    this.fileName.set(null);
    this.statement.set(null);
    this.result.set(null);
    this.rechecked.set(false);
    this.error.set(null);
    this.errors.set([]);
    this.busy.set(false);
    this.reading.set(false);
  }

  private submit(
    request: ReturnType<CodStatementsApiService['preview']>,
    rechecking = false,
  ): void {
    const selection = this.selection;
    const scope = this.scope();
    const current = () => selection === this.selection && scope === this.scope();
    this.error.set(null);
    this.errors.set([]);
    this.busy.set(true);
    this.work = request
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          if (current()) this.busy.set(false);
        }),
      )
      .subscribe({
        next: (result) => {
          if (!current() || !result) return;
          this.result.set(result);
          this.rechecked.set(rechecking);
        },
        error: (error: ApiError) => {
          if (!current()) return;
          this.error.set(error.message || 'errors.generic');
          this.errors.set(Object.values(error.errors ?? {}).flat());
        },
      });
  }
}
