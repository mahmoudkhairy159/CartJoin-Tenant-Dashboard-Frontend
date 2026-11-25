import { MoneyPipe } from '@shared/pipes/money.pipe';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, Subject, catchError, finalize, of, switchMap } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { Paginated } from '@core/models/paginated.model';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { PaginatorComponent } from '@shared/components/paginator/paginator.component';
import { SETTLEMENT_PAYMENT_EVIDENCE_PERMISSIONS } from '../../settlements.permissions';

interface PaymentEvidence {
  id: number;
  kind_label: string;
  order_id: number;
  payment_id: number;
  currency_code: string;
  provider_transaction_reference: string | null;
  movement_reference: string | null;
  movement_amount: string | null;
  seller_principal: string | null;
  reference: string;
  case_reference: string | null;
  reverses_id: number | null;
  refund_id: number | null;
  amount: string;
  seller_effect: string;
  effective_at: string;
  evidence_sha256: string;
  approved: boolean | null;
  reviewed_at: string | null;
  posted_at: string | null;
  can_review: boolean;
  review_note: string | null;
}

@Component({
  selector: 'app-payment-evidence',
  imports: [MoneyPipe,DatePipe, EntityCardComponent, HasPermissionDirective, MatButtonModule, PaginatorComponent, ReactiveFormsModule, TranslatePipe],
  templateUrl: './payment-evidence.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PaymentEvidenceComponent {
  private readonly api = inject(ApiClient);
  private readonly destroyRef = inject(DestroyRef);
  private readonly endpoint = 'settlement-payment-evidence';
  private readonly requests = new Subject<number>();
  private readonly forms = inject(FormBuilder).nonNullable;
  readonly permissions = SETTLEMENT_PAYMENT_EVIDENCE_PERMISSIONS;
  readonly page = signal<Paginated<PaymentEvidence> | null>(null);
  readonly selected = signal<PaymentEvidence | null>(null);
  readonly pendingOnly = signal(true);
  readonly loadError = signal(false);
  readonly busy = signal(false);
  readonly operationError = signal(false);
  readonly note = this.forms.control('');
  readonly form = this.forms.group({
    kind: 1, order_id: '', payment_id: '', reference: '', case_reference: '', provider_transaction_reference: '',
    reverses_id: '', refund_id: '', evidence_sha256: '', effective_at: '', amount: '',
    movement_reference: '', movement_amount: '', seller_principal: '',
  });

  constructor() {
    this.requests.pipe(
      switchMap((page) => {
        return this.api.get<Paginated<PaymentEvidence>>(this.endpoint, {
          params: { page, ...(this.pendingOnly() ? { pending: '1' } : {}) },
        }).pipe(catchError(() => of(undefined)));
      }),
      takeUntilDestroyed(),
    ).subscribe((page) => {
      this.page.set(page ?? null);
      this.loadError.set(!page);
    });
    this.reload();
  }

  reload(page = 1): void {
    this.requests.next(page);
  }

  select(entry: PaymentEvidence): void {
    this.selected.set(entry);
    this.note.reset();
    this.operationError.set(false);
  }

  submit(): void {
    const form = this.form.getRawValue();
    const kind = Number(form.kind);
    const processor = kind <= 2 || kind === 7;
    const body = {
      kind, order_id: Number(form.order_id), payment_id: Number(form.payment_id), reference: form.reference.trim(),
      evidence_sha256: form.evidence_sha256.trim(), amount: form.amount.trim(), effective_at: form.effective_at.length === 16 ? `${form.effective_at}:00Z` : `${form.effective_at}Z`,
      ...(processor ? { case_reference: form.case_reference.trim(), provider_transaction_reference: form.provider_transaction_reference.trim() } : {}),
      ...(processor && (form.movement_reference.trim() || form.movement_amount.trim()) ? {
        movement_reference: form.movement_reference.trim(), movement_amount: form.movement_amount.trim(),
      } : {}),
      ...(kind === 4 && form.seller_principal.trim() ? { seller_principal: form.seller_principal.trim() } : {}),
      ...(kind === 2 || kind === 7 ? { reverses_id: Number(form.reverses_id) } : {}),
      ...(kind === 5 || kind === 6 ? { refund_id: Number(form.refund_id) } : {}),
    };
    this.write(this.api.post<PaymentEvidence>(this.endpoint, body), () => this.form.reset());
  }

  review(approved: boolean): void {
    const entry = this.selected();
    const note = this.note.value.trim();
    if (entry?.can_review && note.length >= 10) {
      this.write(this.api.post<PaymentEvidence>(`${this.endpoint}/${entry.id}/review`, { approved, note }));
    }
  }

  private write(request: Observable<PaymentEvidence | undefined>, onSuccess?: () => void): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.operationError.set(false);
    request.pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.busy.set(false)),
    ).subscribe({
      next: (entry) => {
        if (!entry) { this.operationError.set(true); return; }
        onSuccess?.();
        this.select(entry);
        this.reload();
      },
      error: () => this.operationError.set(true),
    });
  }
}
