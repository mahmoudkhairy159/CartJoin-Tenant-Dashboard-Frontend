import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe } from '@ngx-translate/core';
import { map } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { InventoryBalance } from '@domain/models/inventory.model';
import { EntitySelectComponent, EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { InventoryApiService } from '../../services/inventory-api.service';

@Component({
  selector: 'app-stock-transfer-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EntitySelectComponent, MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule,
    ReactiveFormsModule, TranslatePipe],
  template: `
    <form class="create-dialog-box app-dialog" [formGroup]="form" (ngSubmit)="submit()" [attr.aria-busy]="busy()">
      <h2 mat-dialog-title>{{ 'inventory.transfer.title' | translate }}</h2>
      <div mat-dialog-content>
        <p>{{ 'inventory.transfer.from' | translate }} <bdi>{{ source.location_name || '#' + source.location_id }}</bdi></p>
        <p>{{ 'inventory.transfer.available' | translate }} <bdi>{{ source.available }}</bdi></p>
        @if (error(); as message) { <p role="alert">{{ message | translate }}</p> }
        <app-entity-select formControlName="to_location_id" [source]="locationSource"
          [required]="true" [label]="'inventory.transfer.to' | translate" />
        <mat-form-field appearance="fill">
          <mat-label>{{ 'inventory.transfer.quantity' | translate }}</mat-label>
          <input matInput type="number" step="1" formControlName="quantity" />
          @if (quantityError(); as message) { <mat-error>{{ message | translate }}</mat-error> }
        </mat-form-field>
      </div>
      <mat-dialog-actions align="end">
        <button mat-button type="button" [disabled]="busy()" (click)="dialog.close(false)">{{ 'dialog.cancel' | translate }}</button>
        <button mat-flat-button type="submit" [disabled]="busy() || form.invalid">{{ 'inventory.transfer.submit' | translate }}</button>
      </mat-dialog-actions>
    </form>
  `,
})
export class StockTransferDialogComponent {
  readonly source = inject<InventoryBalance>(MAT_DIALOG_DATA);
  readonly dialog = inject(MatDialogRef<StockTransferDialogComponent, boolean>);
  private readonly api = inject(InventoryApiService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly submitState = createAsyncFormSubmit();
  private idempotencyKey = crypto.randomUUID();
  readonly busy = this.submitState.busy;
  readonly error = this.submitState.formError;
  readonly form = this.fb.group({
    to_location_id: this.fb.control<number | null>(null, Validators.required),
    quantity: this.fb.control<number | null>(null, [Validators.required, Validators.min(1), Validators.max(this.source.available), Validators.pattern(/^\d+$/)]),
  });
  readonly locationSource: EntitySelectSource = (query) => this.api.locationOptionsSource(query).pipe(
    map((page) => page && ({ ...page, items: page.items.filter(({ id }) => id !== this.source.location_id) })),
  );

  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.idempotencyKey = crypto.randomUUID();
    });
  }

  quantityError(): string | null {
    return fieldError(this.form.controls.quantity);
  }

  submit(): void {
    const { to_location_id, quantity } = this.form.getRawValue();
    if (!to_location_id || !quantity || !this.submitState.begin(this.form)) return;
    this.api.transfer({
      idempotency_key: this.idempotencyKey,
      variant_id: this.source.variant_id,
      from_location_id: this.source.location_id,
      to_location_id,
      quantity,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.dialog.close(true),
      error: (failure: ApiError) => this.submitState.fail(failure, { form: this.form }),
    });
  }
}
