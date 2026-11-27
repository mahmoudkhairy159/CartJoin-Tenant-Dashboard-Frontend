import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionKey } from '@core/authorization/permission-keys';
import { I18nService } from '@core/i18n/i18n.service';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { CartRecoveryApiService, CartRecoveryPage } from './cart-recovery-api.service';

@Component({
  selector: 'app-cart-recovery',
  standalone: true,
  imports: [
    DatePipe,
    ReactiveFormsModule,
    TranslatePipe,
    HasPermissionDirective,
    EntityCardComponent,
    ActionButtonComponent,
    AlertComponent,
    LoadingBlockComponent,
  ],
  templateUrl: './cart-recovery.component.html',
  styleUrl: './cart-recovery.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CartRecoveryComponent {
  readonly language = inject(I18nService).language;
  private readonly api = inject(CartRecoveryApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirm = createConfirmAction();
  readonly data = signal<CartRecoveryPage | null>(null);
  readonly loading = signal(false);
  readonly error = signal(false);
  readonly page = signal(1);
  readonly selected = signal<number | null>(null);
  readonly retryPermission = 'cart-recovery.retry' as PermissionKey;
  readonly form = inject(NonNullableFormBuilder).group({
    reason: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(500)]],
  });
  constructor() {
    this.load();
  }
  load(page = this.page()): void {
    this.loading.set(true);
    this.error.set(false);
    this.selected.set(null);
    this.api
      .list(page)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          this.data.set(data ?? null);
          this.page.set(page);
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
          this.error.set(true);
        },
      });
  }
  select(id: number): void {
    this.selected.set(id);
    this.form.reset();
  }
  cancelSelection(): void {
    this.selected.set(null);
    this.form.reset();
  }
  retry(): void {
    const id = this.selected();
    const reason = this.form.controls.reason.value.trim();
    this.form.markAllAsTouched();
    if (!id || this.form.invalid || reason.length < 3) return;
    this.confirm.run(
      { title: 'cartRecovery.retry', body: 'cartRecovery.confirm', destructive: false },
      () => this.api.retry(id, reason),
      { success: 'cartRecovery.queued', onSuccess: () => this.load() },
    );
  }
}
