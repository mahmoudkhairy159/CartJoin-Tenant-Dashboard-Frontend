import { Component, DestroyRef, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { TranslatePipe } from '@ngx-translate/core';
import { ApiError } from '@core/models/api-error.model';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { LoyaltyApiService, OrderRewardWork } from '../../services/loyalty-api.service';

@Component({
  selector: 'app-order-reward-work',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    DatePipe,
    TranslatePipe,
    EntityCardComponent,
    ActionButtonComponent,
  ],
  templateUrl: './order-reward-work.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrderRewardWorkComponent {
  private readonly api = inject(LoyaltyApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirm = createConfirmAction();
  readonly rows = signal<OrderRewardWork[]>([]);
  readonly loading = signal(false);
  readonly error = signal(false);
  readonly selected = signal<number | null>(null);
  readonly form = inject(NonNullableFormBuilder).group({
    reason: ['', [Validators.required, Validators.minLength(10), Validators.maxLength(1000)]],
  });

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(false);
    this.api
      .orderRewardWork()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (rows) => {
          this.rows.set(rows ?? []);
          this.loading.set(false);
        },
        error: (_error: ApiError) => {
          this.error.set(true);
          this.loading.set(false);
        },
      });
  }

  select(orderId: number): void {
    this.selected.set(orderId);
    this.form.reset();
  }

  retry(): void {
    const orderId = this.selected();
    this.form.markAllAsTouched();
    if (!orderId || this.form.invalid) return;
    const reason = this.form.controls.reason.value.trim();
    if (reason.length < 10) return;
    this.confirm.run(
      { title: 'loyalty.rewardWork.retry', body: 'loyalty.rewardWork.confirm', destructive: false },
      () => this.api.retryOrderRewards(orderId, reason),
      {
        success: 'loyalty.rewardWork.queued',
        onSuccess: () => {
          this.selected.set(null);
          this.load();
        },
      },
    );
  }
}
