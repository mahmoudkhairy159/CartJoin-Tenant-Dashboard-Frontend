import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { UsersApiService } from '@features/users/services/users-api.service';
import { EntitySelectComponent } from '@shared/components/entity-select/entity-select.component';
import { VariantPickerComponent } from '@shared/components/variant-picker/variant-picker.component';

interface OrderDraft {
  id: string;
  user_id: number;
  status: 'open' | 'placed' | 'expired' | 'revoked';
  share_url: string | null;
  items: { variant_id: number; quantity: number; product_name: string; variant_name: string | null }[];
}

interface DraftPage {
  available: boolean;
  items: OrderDraft[];
  pagination: { current_page: number; last_page: number };
  last_30_days: { created: number; placed: number; paid: number };
}

function draftLine() {
  return new FormGroup({
    variant_id: new FormControl<number | null>(null, Validators.required),
    quantity: new FormControl(1, { nonNullable: true, validators: [Validators.required, Validators.min(1), Validators.max(999)] }),
  });
}

@Component({
  selector: 'app-order-drafts',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe, EntitySelectComponent, VariantPickerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './order-drafts.component.html',
})
export class OrderDraftsComponent implements OnInit {
  private readonly api = inject(ApiClient);
  private readonly destroy = inject(DestroyRef);
  readonly customers = inject(UsersApiService).pickerSource;
  readonly page = signal<DraftPage | null>(null);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal(false);
  readonly copied = signal<string | null>(null);
  readonly form = new FormGroup({
    user_id: new FormControl<number | null>(null, Validators.required),
    items: new FormArray([draftLine()]),
  });

  private submission: { fingerprint: string; key: string } | null = null;

  ngOnInit(): void {
    this.load();
  }

  load(page = 1): void {
    if (this.loading()) return;
    this.loading.set(true);
    this.error.set(false);
    this.api.get<DraftPage>('order-drafts', { params: { page } }).pipe(
      takeUntilDestroyed(this.destroy),
      finalize(() => this.loading.set(false)),
    ).subscribe({
      next: (data) => this.page.set(data ?? null),
      error: () => this.error.set(true),
    });
  }

  addLine(): void {
    if (this.form.controls.items.length < 50) this.form.controls.items.push(draftLine());
  }

  save(): void {
    if (this.form.invalid || this.saving() || !this.page()?.available) return;
    const payload = this.form.getRawValue();
    if (new Set(payload.items.map((line) => line.variant_id)).size !== payload.items.length) {
      this.form.controls.items.setErrors({ duplicate: true });
      return;
    }
    const fingerprint = JSON.stringify(payload);
    if (this.submission?.fingerprint !== fingerprint) this.submission = { fingerprint, key: crypto.randomUUID() };
    this.saving.set(true);
    this.error.set(false);
    this.api.post<OrderDraft>('order-drafts', { ...payload, request_key: this.submission.key }).pipe(
      takeUntilDestroyed(this.destroy),
      finalize(() => this.saving.set(false)),
    ).subscribe({
      next: () => {
        this.form.controls.items.clear();
        this.addLine();
        this.form.controls.user_id.reset();
        this.submission = null;
        this.load();
      },
      error: () => this.error.set(true),
    });
  }

  revoke(draft: OrderDraft): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.api.post(`order-drafts/${encodeURIComponent(draft.id)}/revoke`).pipe(
      takeUntilDestroyed(this.destroy),
      finalize(() => this.saving.set(false)),
    ).subscribe({
      next: () => this.load(this.page()?.pagination.current_page),
      error: () => this.error.set(true),
    });
  }

  async copy(draft: OrderDraft): Promise<void> {
    if (!draft.share_url) return;
    try {
      await navigator.clipboard.writeText(draft.share_url);
      this.copied.set(draft.id);
    } catch {
      this.error.set(true);
    }
  }
}
