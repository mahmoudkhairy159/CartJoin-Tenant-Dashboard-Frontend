import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize, Observable, Subscription } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { UsersApiService } from '@features/users/services/users-api.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntitySelectComponent } from '@shared/components/entity-select/entity-select.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { VariantPickerComponent } from '@shared/components/variant-picker/variant-picker.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { OrderDraft, OrderDraftPage } from '../../models/order-servicing.models';
import { ORDER_PERMISSIONS } from '../../orders.permissions';
import { OrdersApiService } from '../../services/orders-api.service';

function draftLine() {
  return new FormGroup({
    variant_id: new FormControl<number | null>(null, Validators.required),
    quantity: new FormControl(1, { nonNullable: true, validators: [Validators.required, Validators.min(1), Validators.max(999)] }),
  });
}

@Component({
  selector: 'app-order-drafts',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    TranslatePipe,
    ActionButtonComponent,
    AlertComponent,
    EmptyStateComponent,
    EntityCardComponent,
    EntitySelectComponent,
    LoadingBlockComponent,
    VariantPickerComponent,
    LocalDateTimePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './order-drafts.component.html',
  styleUrl: './order-drafts.component.scss',
})
export class OrderDraftsComponent {
  private readonly api = inject(OrdersApiService);
  private readonly destroy = inject(DestroyRef);
  private readonly session = inject(SessionStore);
  private readonly permissions = inject(PermissionService);
  readonly customers = inject(UsersApiService).pickerSource;
  private readonly scope = computed(() => {
    const actor = this.session.tenantAdmin();
    const credential = this.session.credential();
    if (!actor || !credential || !this.permissions.has(actor.role, ORDER_PERMISSIONS.manageDrafts)) return null;
    return `${actor.tenant_id}:${actor.id}:${credential.sessionId ?? ''}`;
  });
  private readonly draftPage = signal<{ scope: string; result: OrderDraftPage } | null>(null);
  readonly page = computed(() => {
    const page = this.draftPage();
    return page?.scope === this.scope() ? page.result : null;
  });
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal(false);
  readonly copied = signal<string | null>(null);
  readonly form = new FormGroup({
    user_id: new FormControl<number | null>(null, Validators.required),
    items: new FormArray([draftLine()]),
    remind_buyer: new FormControl(false, { nonNullable: true }),
  });

  private submission: { fingerprint: string; key: string } | null = null;
  private read?: Subscription;
  private write?: Subscription;

  constructor() {
    effect(() => {
      const scope = this.scope();
      untracked(() => {
        this.read?.unsubscribe();
        this.write?.unsubscribe();
        this.draftPage.set(null);
        this.copied.set(null);
        this.loading.set(false);
        this.saving.set(false);
        this.error.set(false);
        this.resetDraft();
        if (scope) this.load();
      });
    });
  }

  load(page = 1): void {
    const scope = this.scope();
    if (!scope || this.loading()) return;
    this.loading.set(true);
    this.error.set(false);
    this.read = this.api.orderDrafts(page).pipe(
      takeUntilDestroyed(this.destroy),
      finalize(() => { if (scope === this.scope()) this.loading.set(false); }),
    ).subscribe({
      next: (result) => {
        if (scope === this.scope()) this.draftPage.set(result ? { scope, result } : null);
      },
      error: () => { if (scope === this.scope()) this.error.set(true); },
    });
  }

  addLine(): void {
    if (this.form.controls.items.length < 50) this.form.controls.items.push(draftLine());
  }

  save(): void {
    if (this.form.invalid || this.saving() || !this.page()?.available) return;
    const { user_id, items, remind_buyer } = this.form.getRawValue();
    const lines = items.flatMap(({ variant_id, quantity }) => variant_id === null ? [] : [{ variant_id, quantity }]);
    if (user_id === null || lines.length !== items.length) return;
    if (new Set(lines.map((line) => line.variant_id)).size !== lines.length) {
      this.form.controls.items.setErrors({ duplicate: true });
      return;
    }
    const payload = { user_id, items: lines, ...(remind_buyer ? { remind_buyer: true as const } : {}) };
    const fingerprint = JSON.stringify(payload);
    if (this.submission?.fingerprint !== fingerprint) this.submission = { fingerprint, key: crypto.randomUUID() };
    this.submit(this.api.createDraft({ ...payload, request_key: this.submission.key }), () => {
      this.resetDraft();
      this.load();
    });
  }

  revoke(draft: OrderDraft): void {
    if (this.saving() || !this.page()?.items.some((item) => item.id === draft.id && item.status === 'open')) return;
    this.submit(this.api.revokeDraft(draft.id), () => this.load(this.page()?.pagination.current_page));
  }

  async copy(draft: OrderDraft): Promise<void> {
    const scope = this.scope();
    if (!scope || !draft.share_url || !this.page()?.items.some((item) => item.id === draft.id)) return;
    try {
      await navigator.clipboard.writeText(draft.share_url);
      if (scope === this.scope()) this.copied.set(draft.id);
    } catch {
      if (scope === this.scope()) this.error.set(true);
    }
  }

  private resetDraft(): void {
    this.form.controls.items.clear();
    this.addLine();
    this.form.reset();
    this.submission = null;
  }

  private submit(request: Observable<OrderDraft | undefined>, success: () => void): void {
    const scope = this.scope();
    if (!scope) return;
    this.saving.set(true);
    this.error.set(false);
    this.write = request.pipe(
      takeUntilDestroyed(this.destroy),
      finalize(() => { if (scope === this.scope()) this.saving.set(false); }),
    ).subscribe({
      next: () => { if (scope === this.scope()) success(); },
      error: () => { if (scope === this.scope()) this.error.set(true); },
    });
  }
}
