import { Component, DestroyRef, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { TranslatePipe } from '@ngx-translate/core';
import { ApiError } from '@core/models/api-error.model';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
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
    AlertComponent,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './order-reward-work.component.html',
  styles: `
    .reward-work__intro {
      margin-block-end: var(--cj-space-4);
      color: var(--cj-muted);
      font-size: var(--cj-text-md);
    }
    .reward-work__list {
      margin-block-start: var(--cj-space-4);
    }
    .reward-work__row {
      display: grid;
      justify-items: start;
      gap: var(--cj-space-2);
      padding-block: var(--cj-space-4);
      border-block-end: 1px solid var(--cj-hairline);
    }
    .reward-work__row:last-child {
      border-block-end: 0;
    }
    .reward-work__meta,
    .reward-work__state {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--cj-space-2);
      margin: 0;
      color: var(--cj-text);
      font-size: var(--cj-text-md);
      font-variant-numeric: tabular-nums;
    }
    .reward-work__ref {
      color: var(--cj-ink);
      font-family: var(--cj-font-mono);
    }
    .reward-work__form {
      display: grid;
      justify-items: start;
      gap: var(--cj-space-2);
      width: 100%;
    }
    .reward-work__label {
      color: var(--cj-text);
      font-size: var(--cj-text-sm);
      font-weight: var(--cj-weight-medium);
    }
    .reward-work__empty {
      margin: 0;
      color: var(--cj-muted);
    }
  `,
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
