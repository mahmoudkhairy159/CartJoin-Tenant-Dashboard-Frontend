import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';

interface DhlTracking {
  status: 'pre_transit' | 'in_transit' | 'delivered' | 'exception' | 'unknown';
  occurred_at: string | null;
}

@Component({
  selector: 'app-dhl-tracking',
  imports: [DatePipe, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" class="btn btn-outline-secondary btn-sm mt-2"
      [disabled]="loading()" (click)="lookup()">{{ 'dhlTracking.lookup' | translate }}</button>
    @if (result(); as tracking) {
      <p class="small mb-0 mt-2" role="status">
        {{ 'dhlTracking.status.' + tracking.status | translate }}
        @if (tracking.occurred_at) {
          · {{ tracking.occurred_at | date:'medium' }}
        }
      </p>
      <p class="small muted-color mb-0">{{ 'dhlTracking.informational' | translate }}</p>
    } @else if (unavailable()) {
      <p class="small text-danger mb-0 mt-2" role="alert">{{ 'dhlTracking.unavailable' | translate }}</p>
    }
  `,
})
export class DhlTrackingComponent {
  private readonly api = inject(ApiClient);
  private readonly destroyRef = inject(DestroyRef);
  readonly shipmentId = input.required<number>();
  readonly labelId = input.required<number>();
  readonly loading = signal(false);
  readonly result = signal<DhlTracking | null>(null);
  readonly unavailable = signal(false);

  lookup(): void {
    if (this.loading()) return;
    this.loading.set(true);
    this.result.set(null);
    this.unavailable.set(false);
    this.api.get<DhlTracking>(`shipments/${this.shipmentId()}/labels/${this.labelId()}/dhl-tracking`)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.loading.set(false)))
      .subscribe({
        next: (result) => result ? this.result.set(result) : this.unavailable.set(true),
        error: () => this.unavailable.set(true),
      });
  }
}
