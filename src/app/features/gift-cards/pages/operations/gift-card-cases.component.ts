import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { DatePipe, JsonPipe, KeyValuePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { Paginated } from '@core/models/paginated.model';
import { ApiError } from '@core/models/api-error.model';
import { CurrencyLookup } from '@shared/utils/currency-lookup';
import { newIdempotencyKey } from '@shared/utils/idempotency';

interface GiftCardCase {
  public_id: string;
  rule: string;
  severity: string;
  status: string;
  first_seen_at: string;
  expected_amount?: string;
  actual_amount?: string;
  currency_id?: number;
  card_public_id?: string;
  order_id?: number;
  refund_id?: number;
  assignee_id?: number;
  assignee_type?: string;
  evidence?: unknown;
  version: number;
  can_manage?: boolean;
  can_hold?: boolean;
  can_release?: boolean;
  history?: { action: string; reason?: string; actor_id?: number; created_at: string }[];
}

interface RunFinding {
  case_public_id: string;
  rule: string;
}

interface GiftCardRun {
  public_id: string;
  status: string;
  as_of: string;
  cards_checked: number;
  finding_count: number;
  liability?: {
    period_start: string;
    period_end: string;
    currencies: { currency_id: number; opening: string; closing: string; net_movement: string; movements: Record<string, string> }[];
  };
  findings?: Paginated<RunFinding>;
}

interface GiftCardRuns {
  runs: Paginated<GiftCardRun>;
  last_successful_run_at: string | null;
  can_manage: boolean;
}

@Component({
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ActionButtonComponent, AlertComponent, EmptyStateComponent, LoadingBlockComponent, DatePipe, FormsModule, JsonPipe, KeyValuePipe, RouterLink, TranslatePipe],
  templateUrl: './gift-card-cases.component.html',
  styleUrl: './gift-card-operations.scss',
})
export class GiftCardCasesComponent {
  private readonly api = inject(ApiClient);
  private readonly currency = inject(CurrencyLookup);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);

  readonly finance = this.route.snapshot.data['kind'] === 'reconciliation';
  readonly path = this.finance ? 'gift-card-reconciliation-cases' : 'gift-card-security-cases';
  readonly runsPath = 'gift-card-reconciliation-runs';
  readonly cases = signal<Paginated<GiftCardCase> | undefined>(undefined);
  readonly runs = signal<GiftCardRuns | undefined>(undefined);
  readonly selected = signal<GiftCardCase | undefined>(undefined);
  readonly detailRun = signal<GiftCardRun | undefined>(undefined);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly status = signal('');
  readonly action = signal('');
  readonly reason = signal('');
  readonly assignee = signal<number | null>(null);
  readonly actions = computed(() => {
    const item = this.selected();
    if (!item) return [];
    const options: string[] = [];
    if (item.can_manage && item.status !== 'resolved' && item.status !== 'dismissed') {
      options.push('assign');
      if (this.finance) {
        options.push('recheck', 'verify');
      } else {
        if (item.status === 'open') options.push('acknowledge');
        if (item.status === 'open' || item.status === 'acknowledged') options.push('investigate');
      }
      if (this.finance || item.status === 'investigating') options.push('resolve');
      options.push('dismiss');
      if (item.status === 'investigating' && item.card_public_id && item.can_hold) options.push('hold');
      if (item.status === 'investigating' && item.card_public_id && item.can_release) options.push('release');
    }
    return options;
  });
  readonly reasonRequired = computed(() => ['resolve', 'dismiss', 'hold', 'release'].includes(this.action()));
  private runRequestKey: string | null = null;
  private caseLoadVersion = 0;
  private caseDetailVersion = 0;

  constructor() {
    this.loadCases();
    if (this.finance) this.loadRuns();
  }

  label(value: string): string {
    return value.replace(/[-_]/g, ' ');
  }

  refresh(): void {
    this.loadCases(this.cases()?.pagination.current_page ?? 1);
    if (this.finance) this.loadRuns(this.runs()?.runs.pagination.current_page ?? 1);
    const selected = this.selected();
    if (selected) this.openCase(selected.public_id);
  }

  loadCases(page = 1): void {
    const version = ++this.caseLoadVersion;
    this.error.set('');
    const status = this.status();
    this.api.get<Paginated<GiftCardCase>>(this.path, { params: { page, ...(status ? { status } : {}) } })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => { if (version === this.caseLoadVersion) this.cases.set(result); },
        error: (error: ApiError) => { if (version === this.caseLoadVersion) this.fail(error); },
      });
  }

  loadRuns(page = 1): void {
    this.api.get<GiftCardRuns>(this.runsPath, { params: { page } })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (result) => this.runs.set(result), error: (error: ApiError) => this.fail(error) });
  }

  currencyCode(id: number): string {
    return this.currency.codeFor(id) ?? `#${id}`;
  }

  openRun(id: string, page = 1): void {
    this.api.get<GiftCardRun>(`${this.runsPath}/${id}`, { params: { page } })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (result) => this.detailRun.set(result), error: (error: ApiError) => this.fail(error) });
  }

  openCase(id: string): void {
    const version = ++this.caseDetailVersion;
    this.api.get<GiftCardCase>(`${this.path}/${id}`)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          if (version !== this.caseDetailVersion) return;
          this.selected.set(result);
          this.action.set('');
          this.reason.set('');
          this.assignee.set(result?.assignee_type === 'tenant_admin' ? result.assignee_id ?? null : null);
        },
        error: (error: ApiError) => { if (version === this.caseDetailVersion) this.fail(error); },
      });
  }

  startRun(): void {
    this.runRequestKey ??= newIdempotencyKey();
    this.busy.set(true);
    this.error.set('');
    this.api.post(this.runsPath, { idempotency_key: this.runRequestKey })
      .pipe(finalize(() => this.busy.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => { this.runRequestKey = null; this.loadRuns(); },
        error: (error: ApiError) => this.fail(error),
      });
  }

  updateCase(): void {
    const item = this.selected();
    const action = this.action();
    if (!item || !this.actions().includes(action) || (this.reasonRequired() && !this.reason().trim())) return;
    this.busy.set(true);
    this.error.set('');
    this.api.post<GiftCardCase>(`${this.path}/${item.public_id}/${action}`, {
      version: item.version,
      ...(this.reason().trim() ? { reason: this.reason().trim() } : {}),
      ...(action === 'assign' && this.assignee() ? { assignee_id: this.assignee() } : {}),
    }).pipe(finalize(() => this.busy.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.openCase(item.public_id);
          this.loadCases(this.cases()?.pagination.current_page ?? 1);
        },
        error: (error: ApiError) => this.fail(error),
      });
  }

  private fail(error: ApiError): void {
    this.error.set(error.message || 'errors.generic');
  }
}
