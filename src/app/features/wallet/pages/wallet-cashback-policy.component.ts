import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { WalletApiService } from '../services/wallet-api.service';

@Component({
  standalone: true,
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card p-3">
      <h2>{{ 'walletOps.cashbackPolicy' | translate }}</h2>
      <label>{{ 'walletOps.currencyId' | translate }}
        <input type="number" min="1" [disabled]="busy()" (input)="currencyChanged($any($event.target).valueAsNumber)" />
      </label>
      <button type="button" [disabled]="!validCurrency() || busy()" (click)="load()">{{ 'walletOps.refresh' | translate }}</button>
      @if (loaded() === currencyId()) {
        <label>{{ 'walletOps.rate' | translate }}
          <input type="number" min="0" max="10000" step="1" [value]="rate()" [disabled]="busy()" (input)="rate.set($any($event.target).valueAsNumber)" />
        </label>
        <button type="button" [disabled]="busy() || !validRate()" (click)="save()">{{ 'walletOps.apply' | translate }}</button>
      }
      @if (message()) { <p role="status">{{ message() | translate }}</p> }
    </section>`,
})
export class WalletCashbackPolicyComponent {
  private readonly api = inject(WalletApiService);
  private readonly destroyRef = inject(DestroyRef);
  readonly currencyId = signal(0);
  readonly loaded = signal<number | null>(null);
  readonly rate = signal(0);
  readonly message = signal('');
  readonly busy = signal(false);

  validCurrency(): boolean { return Number.isSafeInteger(this.currencyId()) && this.currencyId() > 0; }
  validRate(): boolean { return Number.isSafeInteger(this.rate()) && this.rate() >= 0 && this.rate() <= 10000; }
  currencyChanged(value: number): void { this.currencyId.set(value); this.loaded.set(null); this.message.set(''); }
  load(): void { this.request(false); }
  save(): void { this.request(true); }

  private request(save: boolean): void {
    const currency = this.currencyId();
    if (this.busy() || !this.validCurrency() || (save && (this.loaded() !== currency || !this.validRate()))) return;
    this.busy.set(true);
    this.message.set('');
    const request = save ? this.api.saveCashbackPolicy(currency, this.rate()) : this.api.cashbackPolicy(currency);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: policy => {
        this.busy.set(false);
        if (!policy || policy.currency_id !== currency) { this.message.set('errors.generic'); return; }
        this.loaded.set(currency);
        this.rate.set(policy.basis_points);
        if (save) this.message.set('walletOps.saved');
      },
      error: error => { this.busy.set(false); this.message.set(error.message || 'errors.generic'); },
    });
  }
}
