import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatExpansionModule } from '@angular/material/expansion';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, of, tap } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { OrderStatus } from '@domain/enums/order-status';
import { Order, canTransitionOrder, isTerminalOrderStatus } from '@domain/models/order.model';
import { relatedDetailTabs } from '@features/relationships/related-detail-tabs';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import {
  DetailTabsComponent,
  DetailTabContentDirective,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { ORDER_PERMISSIONS } from '../../orders.permissions';
import { OrdersApiService } from '../../services/orders-api.service';
import {
  orderStatusLabels,
  orderStatusVariant,
  orderTotalRows,
  paymentStatusLabels,
  paymentStatusVariant,
  shippingStatusLabels,
  shippingStatusVariant,
} from '../order-views';

/**
 * One order: what was bought, what it cost, where it is, and what the store can
 * do about it.
 *
 * **Only legal status moves are offered**, mirroring `OrderService`'s
 * transition map. An illegal one throws server-side, and rendering a button for
 * it would teach the operator nothing.
 *
 * **Cancelling is offered separately** from the other moves even though
 * `cancelled` is in the same map, because it is a different route with its own
 * permission key and its own field name (`reason`, not `comment`). A role can
 * be allowed to advance an order without being allowed to cancel one.
 *
 * Notes default to **internal**, matching the controller's own default — a note
 * the customer can see is the deliberate choice, not the accident.
 */
@Component({
  selector: 'app-order-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    MoneyPipe,
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    MatCheckboxModule,
    MatExpansionModule,
    ActionButtonComponent,
    AlertComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    EntityCardComponent,
    EntityLinkComponent,
    HasPermissionDirective,
    StatusChipComponent,
  ],
  templateUrl: './order-detail.component.html',
  styleUrl: './order-detail.component.scss',
})
export class OrderDetailComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(OrdersApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirm = createConfirmAction();

  readonly permissionsMap = ORDER_PERMISSIONS;
  readonly overviewTabs = [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
  ];
  readonly relatedTabs = computed(() => relatedDetailTabs('order', this.orderId()));

  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly order = signal<Order | null>(null);
  readonly orderId = signal<number | null>(null);
  readonly addingNote = signal(false);
  readonly noteError = signal<string | null>(null);

  readonly statusLabels = translatedComputed(() => orderStatusLabels(this.i18n));
  readonly paymentLabels = translatedComputed(() => paymentStatusLabels(this.i18n));
  readonly shippingLabels = translatedComputed(() => shippingStatusLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('orders.emptyValue'));

  readonly statusVariant = orderStatusVariant;
  readonly paymentVariant = paymentStatusVariant;
  readonly shippingVariant = shippingStatusVariant;

  readonly items = computed(() => this.order()?.items ?? []);
  readonly addresses = computed(() => this.order()?.addresses ?? []);
  readonly notes = computed(() => this.order()?.notes ?? []);

  /** Newest first: the most recent change is the one being acted on. */
  readonly history = computed(() => [...(this.order()?.status_history ?? [])].reverse());

  readonly totals = computed(() => {
    const current = this.order();
    return current ? orderTotalRows(current) : [];
  });

  readonly placedAt = computed(() =>
    formatBackendUtcDateTime(
      this.order()?.placed_at ?? this.order()?.created_at ?? null,
      this.locale,
      'long',
      this.dash(),
    ),
  );

  readonly isTerminal = computed(() => {
    const current = this.order();
    return current ? isTerminalOrderStatus(current.status) : false;
  });

  /**
   * The forward moves, excluding cancellation.
   *
   * Cancel has its own route, its own key and its own prompt, so it is offered
   * on its own rather than mixed in with "advance this order".
   */
  readonly availableTransitions = computed<readonly OrderStatus[]>(() => {
    const current = this.order();
    if (!current) {
      return [];
    }
    if (!this.permissions.has(this.session.tenantAdmin()?.role, ORDER_PERMISSIONS.updateStatus)) {
      return [];
    }
    return (Object.keys(this.statusLabels()) as OrderStatus[]).filter(
      (target) => target !== OrderStatus.CANCELLED && canTransitionOrder(current.status, target),
    );
  });

  readonly canCancel = computed(() => {
    const current = this.order();
    return (
      !!current &&
      canTransitionOrder(current.status, OrderStatus.CANCELLED) &&
      this.permissions.has(this.session.tenantAdmin()?.role, ORDER_PERMISSIONS.cancel)
    );
  });

  readonly noteForm = this.fb.group({
    body: ['', [Validators.required, Validators.maxLength(5000)]],
    is_internal: this.fb.control(true),
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.orderId.set(id);
      if (id === null) {
        this.status.set('not-found');
        return;
      }
      this.load(id);
    });
  }

  reload(): void {
    const id = this.orderId();
    if (id !== null) {
      this.load(id);
    }
  }

  backToList(): void {
    void this.router.navigate(['/orders']);
  }

  statusText(status: OrderStatus): string {
    return this.statusLabels()[status] ?? status;
  }

  /** Moves the order to `target`, after confirming what that means. */
  changeStatus(target: OrderStatus): void {
    const id = this.orderId();
    if (id === null) {
      return;
    }

    this.confirm.run(
      {
        title: 'orders.transitions.title',
        body: 'orders.transitions.prompt',
        bodyParams: { status: this.statusText(target), number: this.order()?.order_number ?? '' },
        confirmLabel: 'orders.transitions.confirm',
        destructive: false,
      },
      () => this.api.updateStatus(id, { status: target }, formWriteOptions()),
      {
        success: 'orders.transitions.success',
        onSuccess: () => this.load(id),
        onError: (error) => this.handleTransitionError(error, id),
      },
    );
  }

  confirmCancel(): void {
    const id = this.orderId();
    if (id === null) {
      return;
    }

    this.confirm.run(
      {
        title: 'orders.cancel.title',
        body: 'orders.cancel.prompt',
        bodyParams: { number: this.order()?.order_number ?? '' },
        confirmLabel: 'orders.cancel.confirm',
        destructive: true,
      },
      () => this.api.cancel(id, {}, formWriteOptions()),
      {
        success: 'orders.cancel.success',
        onSuccess: () => this.load(id),
        onError: (error) => this.handleTransitionError(error, id),
      },
    );
  }

  addNote(): void {
    const id = this.orderId();
    if (id === null || this.addingNote()) {
      return;
    }

    this.noteForm.markAllAsTouched();
    if (this.noteForm.invalid) {
      this.noteError.set('orders.notes.errors.required');
      return;
    }

    this.noteError.set(null);
    this.addingNote.set(true);

    const raw = this.noteForm.getRawValue();
    this.api
      .addNote(id, { body: raw.body, is_internal: raw.is_internal }, formWriteOptions())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.addingNote.set(false);
          this.noteForm.reset({ body: '', is_internal: true });
          this.toast.success('orders.notes.added');
          // The route answers with the note, not the order, so the list of
          // notes has to be read back rather than appended to optimistically.
          this.load(id);
        },
        error: (error: ApiError) => {
          this.addingNote.set(false);
          this.noteError.set(error.message || 'errors.generic');
        },
      });
  }

  isInternal(note: { is_internal: boolean | 0 | 1 }): boolean {
    return note.is_internal === true || note.is_internal === 1;
  }

  formatDate(value: string | null): string {
    return formatBackendUtcDateTime(value, this.locale, 'medium', this.dash());
  }

  /**
   * A rejected transition is a 422, and it means the order moved underneath the
   * page — another operator, or an event from the payment provider. Surfacing
   * the server's reason and reloading shows what the state actually is now.
   */
  private handleTransitionError(
    error: { statusCode: number; message?: string },
    id: number,
  ): boolean {
    if (error.statusCode === 422) {
      this.toast.error(error.message || 'orders.transitions.illegal');
      this.load(id);
      return true;
    }
    return false;
  }

  private load(id: number): void {
    this.status.set('loading');

    this.api
      .show(id)
      .pipe(
        tap((order) => {
          if (!order) {
            this.status.set('not-found');
            return;
          }
          this.order.set(order);
          this.status.set('ready');
        }),
        catchError((error: ApiError) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            return of(undefined);
          }
          this.loadError.set(error.message || 'errors.generic');
          this.status.set('error');
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }
}
