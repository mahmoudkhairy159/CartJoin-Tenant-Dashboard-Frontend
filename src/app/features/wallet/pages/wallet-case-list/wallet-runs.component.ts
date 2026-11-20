import { RouterLink } from '@angular/router';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { WalletReconciliationRun } from '@domain/models/wallet.model';
import { WalletApiService } from '../../services/wallet-api.service';

@Component({
  selector: 'app-wallet-runs',
  standalone: true,
  imports: [RouterLink, TranslatePipe, HasPermissionDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card p-3 mt-3">
      <h3>{{ 'walletOps.runs' | translate }}</h3>
      <div>
        <button type="button" (click)="load(page())">{{ 'walletOps.refresh' | translate }}</button>
        <button *appHasPermission="'wallet.reconciliation.resolve'" [disabled]="busy()" type="button" (click)="start()">{{ 'walletOps.start' | translate }}</button>
      </div>
      @if (error()) { <p role="alert">{{ error() | translate }}</p> }
      <table class="table">
        <thead><tr>
          @for (key of ['started', 'status', 'scanned', 'mismatches']; track key) { <th>{{ 'walletOps.' + key | translate }}</th> }
        </tr></thead>
        <tbody>
          @for (run of rows(); track run.public_id) {
            <tr><td><button (click)="detail(run.public_id)">{{ run.created_at }}</button></td>
              <td>{{ 'walletOps.statuses.' + run.status | translate }}</td><td>{{ run.scanned_accounts }}</td><td>{{ run.mismatched_accounts }}</td></tr>
          }
        </tbody>
      </table>
      @if (lastPage() > 1) {
        <div><button [disabled]="page() <= 1" (click)="load(page()-1)">‹</button>
          {{ page() }} / {{ lastPage() }} <button [disabled]="page() >= lastPage()" (click)="load(page()+1)">›</button></div>
      }
      @if (selected(); as run) {
        <p><bdi>{{ run.public_id }}</bdi> · {{ 'walletOps.statuses.' + run.status | translate }}
          · {{ 'walletOps.scanned' | translate }} {{ run.scanned_accounts }}
          · {{ 'walletOps.mismatches' | translate }} {{ run.mismatched_accounts }}
          @if (run.completed_at) { · {{ run.completed_at }} }</p>
        <p>{{ 'walletExtra.unowned' | translate }} {{ run.unowned_sources ?? 0 }} · {{ 'walletExtra.findings' | translate }} {{ run.finding_count ?? 0 }}</p>
        <ul>
          @for (case of run.findings; track case.public_id) {
            <li><a [routerLink]="['/wallet/reconciliation-cases', case.public_id]"><bdi>{{ case.public_id }}</bdi></a> · {{ case.detected_at }}</li>
          }
        </ul>
        @if ((run.finding_count ?? 0) > 50) {
          <button [disabled]="findingPage() <= 1" (click)="detail(run.public_id, findingPage()-1)">‹</button>
          {{ findingPage() }}
          <button [disabled]="findingPage()*50 >= (run.finding_count ?? 0)" (click)="detail(run.public_id, findingPage()+1)">›</button>
        }
        @if (run.status === 4 && run.request_key) {
          <button *appHasPermission="'wallet.reconciliation.resolve'" [disabled]="busy()" (click)="start(run.request_key)">{{ 'actions.retry' | translate }}</button>
        }
      }
    </section>`,
})
export class WalletRunsComponent {
  private readonly api = inject(WalletApiService);
  private readonly destroyRef = inject(DestroyRef);
  readonly rows = signal<WalletReconciliationRun[]>([]);
  readonly selected = signal<WalletReconciliationRun | null>(null);
  readonly page = signal(1);
  readonly lastPage = signal(1);
  readonly findingPage = signal(1);
  private detailVersion = 0;
  readonly error = signal('');
  readonly busy = signal(false);

  private pendingKey?: string;

  start(retryKey?: string): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.pendingKey = retryKey ?? this.pendingKey ?? crypto.randomUUID();
    this.api.startRun(this.pendingKey).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: data => { this.pendingKey = undefined; this.busy.set(false); this.selected.set(data?.run ?? null); this.load(1); },
      error: error => { this.busy.set(false); this.error.set(error.message || 'errors.generic'); },
    });
  }

  private version = 0;

  constructor() { this.load(1); }

  load(page: number): void {
    const version = ++this.version;
    this.error.set('');
    this.api.listRuns(page).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => {
        if (version !== this.version) return;
        this.rows.set(result?.items ?? []);
        this.page.set(result?.pagination?.current_page ?? page);
        this.lastPage.set(result?.pagination?.last_page ?? 1);
        const selected = this.selected();
        if (selected) this.detail(selected.public_id, this.findingPage());
      },
      error: error => this.error.set(error.message || 'errors.generic'),
    });
  }

  detail(id: string, page = 1): void {
    const version = ++this.detailVersion;
    this.api.showRun(id, page).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: data => { if (version === this.detailVersion) { this.findingPage.set(page); this.selected.set(data?.run ?? null); } },
      error: error => this.error.set(error.message || 'errors.generic'),
    });
  }
}
