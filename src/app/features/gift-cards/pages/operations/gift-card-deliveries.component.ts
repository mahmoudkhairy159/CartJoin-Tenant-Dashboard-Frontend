import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { ApiError } from '@core/models/api-error.model';
import { GiftCard } from '@domain/models/gift-card.model';

type DeliveryCard = GiftCard & { delivery_target_present?: boolean };

interface Delivery {
  public_id: string;
  status: string;
  attempts: number;
  scheduled_at: string | null;
  sent_at: string | null;
  failure_code: string | null;
  created_at: string;
}

@Component({
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ActionButtonComponent, AlertComponent, EmptyStateComponent, LoadingBlockComponent, DatePipe, FormsModule, RouterLink, TranslatePipe],
  styleUrl: './gift-card-operations.scss',
  template: `
    <div class="gift-ops-bar">
        <a [routerLink]="['/gift-cards', id]">{{ 'giftCardOps.viewCard' | translate }}</a>
    </div>
    @if (error()) { <app-alert tone="danger"><bdi>{{ error() | translate }}</bdi></app-alert> }
    <section class="gift-ops-panel">
      <header class="gift-ops-heading">
        <h2>{{ 'giftCardOps.history' | translate }}</h2>
        <app-action-button
          variant="secondary"
          (clicked)="load()"
        >
          {{ 'giftCardOps.refresh' | translate }}
        </app-action-button>
      </header>
      @if (rows(); as list) {
        <ul>
          @for (delivery of list; track delivery.public_id) {
            <li>{{ ('giftCardOps.' + delivery.status) | translate }}
              · {{ delivery.created_at | date:'medium' }}
              · {{ delivery.attempts }} {{ 'giftCardOps.attempts' | translate }}
              @if (delivery.scheduled_at) { · {{ 'giftCardOps.nextAttempt' | translate }} {{ delivery.scheduled_at | date:'medium' }} }
              @if (delivery.sent_at) { · {{ 'giftCardOps.sentAt' | translate }} {{ delivery.sent_at | date:'medium' }} }
              @if (delivery.failure_code) { · {{ 'giftCardOps.unconfirmed' | translate }} }
            </li>
          } @empty { <li class="gift-ops-empty"><app-empty-state [title]="'giftCardOps.noDeliveries' | translate" /></li> }
        </ul>
      } @else if (!error()) { <app-loading-block layout="table" [columnCount]="3" [label]="'giftCardOps.loading' | translate" /> }
      @if (mayReissue()) {
        <form class="gift-ops-form" (ngSubmit)="reissue()">
          <label>{{ 'giftCardOps.reason' | translate }}
            <input name="reason" maxlength="500" [ngModel]="reason()" (ngModelChange)="reason.set($event)" required />
          </label>
          <app-action-button
            variant="primary"
            type="submit"
            [disabled]="busy() || !reason().trim()"
          >
            {{ 'giftCardOps.reissue' | translate }}
          </app-action-button>
        </form>
        <p>{{ 'giftCardOps.reissueEffect' | translate }}</p>
      }
    </section>`,
})
export class GiftCardDeliveriesComponent {
  private readonly api = inject(ApiClient);
  private readonly destroyRef = inject(DestroyRef);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);

  readonly id = inject(ActivatedRoute).snapshot.paramMap.get('publicId') ?? '';
  readonly rows = signal<readonly Delivery[] | undefined>(undefined);
  readonly card = signal<DeliveryCard | undefined>(undefined);
  readonly error = signal('');
  readonly busy = signal(false);
  readonly reason = signal('');
  readonly mayReissue = computed(() => this.card()?.status === 'active' && !this.card()?.owner_user_id && this.card()?.delivery_target_present &&
    this.permissions.hasAny(this.session.tenantAdmin()?.role ?? null, 'gift-cards.delivery-manage'));

  constructor() { this.load(); }

  load(): void {
    this.error.set('');
    this.api.get<DeliveryCard>(`gift-cards/${this.id}`).pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (card) => this.card.set(card), error: (error: ApiError) => this.fail(error) });
    this.api.get<Delivery[]>(`gift-cards/${this.id}/deliveries`).pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (rows) => this.rows.set(rows ?? []), error: (error: ApiError) => this.fail(error) });
  }

  reissue(): void {
    if (!this.reason().trim() || !this.mayReissue()) return;
    this.busy.set(true);
    this.api.post(`gift-cards/${this.id}/deliveries`, { reason: this.reason().trim() })
      .pipe(finalize(() => this.busy.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: () => { this.reason.set(''); this.load(); }, error: (error: ApiError) => this.fail(error) });
  }

  private fail(error: ApiError): void {
    this.error.set(error.message || 'errors.generic');
  }
}
