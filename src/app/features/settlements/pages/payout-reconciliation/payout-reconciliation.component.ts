import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, Subject, catchError, finalize, of, switchMap } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { PaginatorComponent, PaginatorPageEvent } from '@shared/components/paginator/paginator.component';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { PAYOUT_RECONCILIATION_PERMISSIONS } from '../../settlements.permissions';

interface ReconciliationEntry {
  id: number;
  line_reference: string;
  transfer_reference: string;
  candidate_payout_id: number | null;
  currency_code: string;
  amount: string;
  status_label: string;
  findings: string[];
  classification_version: string | null;
  acknowledged_at: string | null;
  type: 'transfer' | 'return';
  status_key: string;
}

interface ReconciliationImport {
  id: number;
  statement_reference: string;
  status: 'queued' | 'failed' | 'completed';
  row_count: number;
  replayed_rows: number;
}

interface ReconciliationCase {
  entry: ReconciliationEntry;
  reviews: { id: number; actor_id: number; reason: string; reviewed_at: string }[];
  return_posting: { id: number; amount: string } | null;
}

@Component({
  selector: 'app-payout-reconciliation',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EmptyStateComponent, EntityCardComponent, PaginatorComponent, MatButtonModule, TranslatePipe, HasPermissionDirective, MoneyPipe],
  templateUrl: './payout-reconciliation.component.html',
  styles: `
    .statement-import {
      margin: 0;
    }

    .statement-import input {
      max-inline-size: 100%;
    }

    .reconciliation-filters {
      display: flex;
      flex-wrap: wrap;
      align-items: end;
      gap: var(--appSpace3);
      margin-block-end: var(--appContentGap);
    }

    .reconciliation-filters .tagus-form-group {
      flex: 0 1 15rem;
      min-inline-size: 0;
      margin: 0;
    }

    .reconciliation-reviewed {
      display: flex;
      align-items: center;
      gap: var(--appSpace2);
      min-block-size: var(--cj-size-control);
    }
  `,
})
export class PayoutReconciliationComponent {
  private readonly api = inject(ApiClient);
  private readonly destroyRef = inject(DestroyRef);
  private readonly resources = 'payout-reconciliation/';
  private readonly entryRequests = new Subject<number>();
  private readonly importRequests = new Subject<number>();
  readonly permissions = PAYOUT_RECONCILIATION_PERMISSIONS;

  readonly entries = signal<Paginated<ReconciliationEntry> | null>(null);
  readonly imports = signal<Paginated<ReconciliationImport> | null>(null);
  readonly activeCase = signal<ReconciliationCase | null>(null);
  readonly activeImport = signal<ReconciliationImport | null>(null);
  readonly loadError = signal(false);
  readonly actionError = signal<string | null>(null);
  readonly importError = signal(false);
  readonly writePending = signal(false);
  readonly reason = signal('');
  readonly status = signal('');
  readonly showReviewed = signal(false);
  readonly canPostReturn = computed(() => {
    const selected = this.activeCase();
    return !!selected && selected.entry.status_key === 'returned' && selected.entry.findings.length === 0 && !selected.return_posting;
  });

  constructor() {
    this.entryRequests.pipe(
      switchMap((page) => this.readEntries(page).pipe(catchError(() => of(undefined)))),
      takeUntilDestroyed(),
    ).subscribe((result) => {
      this.entries.set(result ?? null);
      this.loadError.set(!result);
    });
    this.importRequests.pipe(
      switchMap((page) => this.api.get<Paginated<ReconciliationImport>>(this.resources + 'imports', {
        params: toQueryParams({ page, per_page: this.imports()?.pagination.per_page ?? 15 }),
      }).pipe(catchError(() => of(undefined)))),
      takeUntilDestroyed(),
    ).subscribe((result) => {
      this.imports.set(result ?? null);
      this.importError.set(!result);
    });
    this.refresh();
  }

  refresh(): void {
    this.entryRequests.next(1);
    this.importRequests.next(1);
  }

  showImport(record: ReconciliationImport | null): void {
    this.activeImport.set(record);
    this.activeCase.set(null);
    this.entryRequests.next(1);
  }

  applyPage(event: PaginatorPageEvent): void {
    this.entryPerPage = event.per_page;
    this.entryRequests.next(event.page);
  }

  applyImportPage(event: PaginatorPageEvent): void {
    this.importRequests.next(event.page);
  }

  filter(value: string, includeAcknowledged = this.showReviewed()): void {
    this.status.set(value);
    this.showReviewed.set(includeAcknowledged);
    this.entryRequests.next(1);
  }

  async importFile(input: HTMLInputElement): Promise<void> {
    const file = input.files?.item(0);
    input.value = '';
    if (!file || this.writePending()) return;
    this.writePending.set(true);
    this.actionError.set(null);
    try {
      if (file.size > 1_048_576) throw new Error('Statement is too large.');
      const data: unknown = JSON.parse(await file.text());
      this.write(this.api.post<ReconciliationImport>(this.resources + 'imports', data),
        (result) => {
          if (result) this.showImport(result);
          this.importRequests.next(1);
        });
    } catch {
      this.actionError.set('settlements.reconciliation.invalidFile');
      this.writePending.set(false);
    }
  }

  retryImport(record: ReconciliationImport): void {
    this.write(this.api.post<ReconciliationImport>(this.resources + 'imports/' + record.id + '/retry', {}),
      (result) => {
        if (result && this.activeImport()?.id === record.id) this.showImport(result);
        this.importRequests.next(1);
      });
  }

  showCase(id: number): void {
    this.reason.set('');
    this.write(this.api.get<ReconciliationCase>(this.resources + 'entries/' + id), (detail) => this.activeCase.set(detail ?? null));
  }

  review(action: 'recheck' | 'acknowledge' | 'post-return'): void {
    const entry = this.activeCase()?.entry;
    if (!entry || (action !== 'recheck' && (this.reason().trim().length < 3 || !entry.classification_version))) return;
    const payload = action === 'recheck' ? {} : { classification_version: entry.classification_version, reason: this.reason().trim() };
    this.write(this.api.post<ReconciliationCase>(this.resources + 'entries/' + entry.id + '/' + action, payload), (detail) => {
      this.reason.set('');
      if (action === 'post-return') {
        this.api.get<ReconciliationCase>(this.resources + 'entries/' + entry.id).pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({ next: (data) => this.activeCase.set(data ?? null), error: () => this.actionError.set('errors.generic') });
      } else {
        this.activeCase.set(detail ?? null);
      }
      this.entryRequests.next(this.entries()?.pagination.current_page ?? 1);
    });
  }

  private entryPerPage = 15;

  private readEntries(page: number): Observable<Paginated<ReconciliationEntry> | undefined> {
    const active = this.activeImport();
    const resource = active === null ? 'exceptions' : 'imports/' + active.id + '/entries';
    return this.api.get<Paginated<ReconciliationEntry>>(this.resources + resource, {
      params: toQueryParams({
        page, per_page: this.entryPerPage, status: active === null ? this.status() || undefined : undefined,
        include_acknowledged: this.showReviewed() ? 1 : undefined,
      }),
    });
  }

  private write<T>(request: Observable<T | undefined>, done: (result: T | undefined) => void): void {
    this.writePending.set(true);
    this.actionError.set(null);
    request.pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.writePending.set(false)),
    ).subscribe({
      next: done,
      error: (error) => this.actionError.set(error?.message || 'errors.generic'),
    });
  }
}
