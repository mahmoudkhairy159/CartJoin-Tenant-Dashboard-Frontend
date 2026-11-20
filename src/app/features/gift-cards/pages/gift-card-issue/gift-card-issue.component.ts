import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import {
  GIFT_CARD_AMOUNT_PATTERN,
  GIFT_CARD_REASON_MAX_LENGTH,
  GiftCard,
  isGiftCardApprovalOutcome,
} from '@domain/models/gift-card.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { newIdempotencyKey } from '@shared/utils/idempotency';
import { CurrencyLookupService } from '../../../currencies/services/currency-lookup.service';
import { GiftCardsApiService } from '../../services/gift-cards-api.service';
import { GIFT_CARD_PERMISSIONS } from '../../gift-cards.permissions';

/**
 * Issue a compensatory gift card.
 *
 * **Only compensatory cards can be created here.** `POST /gift-cards` calls
 * `issueCompensatory`; a purchased card is created by checkout and never by an
 * operator, so there is no type to choose.
 *
 * **The idempotency key is minted once, when the form opens**, and reused for
 * every retry of *this* submission. Generating a fresh one per attempt would
 * defeat the point: a network timeout followed by a retry would issue a second
 * card. It is regenerated only after a success, so the next card gets its own.
 *
 * `reason` is required and audited — a compensatory card is a write-off, not a
 * silent credit.
 */
@Component({
  selector: 'app-gift-card-issue',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    ActionButtonComponent,
    AlertComponent,
    EntitySelectComponent,
  ],
  templateUrl: './gift-card-issue.component.html',
})
export class GiftCardIssueComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(GiftCardsApiService);
  private readonly currencies = inject(CurrencyLookupService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly submitState = createAsyncFormSubmit();

  readonly permissionsMap = GIFT_CARD_PERMISSIONS;
  readonly reasonMaxLength = GIFT_CARD_REASON_MAX_LENGTH;
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  /** One token for this submission, retries included. */
  private idempotencyKey = newIdempotencyKey();

  readonly currencySource: EntitySelectSource = (query) =>
    this.currencies.activeCurrencies({ search: query.search, per_page: query.per_page });

  readonly form = this.fb.group({
    amount: ['', [Validators.required, Validators.pattern(GIFT_CARD_AMOUNT_PATTERN)]],
    currency_id: this.fb.control<number | null>(null, Validators.required),
    reason: ['', [Validators.required, Validators.maxLength(GIFT_CARD_REASON_MAX_LENGTH)]],
    owner_user_id: this.fb.control<number | null>(null, Validators.min(1)),
    recipient_email: this.fb.control<string>('', Validators.email),
    recipient_name: this.fb.control<string>('', Validators.maxLength(255)),
    gift_message: this.fb.control<string>('', Validators.maxLength(1000)),
  });

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  backToList(): void {
    void this.router.navigate(['/gift-cards']);
  }

  submit(): void {
    if (!this.submitState.begin(this.form)) {
      return;
    }

    const raw = this.form.getRawValue();
    if (!raw.owner_user_id && !raw.recipient_email.trim()) {
      this.submitState.finish();
      this.submitState.setFormError('giftCardApprovals.recipientRequired');
      return;
    }

    this.api
      .issue(
        {
          amount: raw.amount,
          currency_id: raw.currency_id as number,
          reason: raw.reason.trim(),
          // Deliberately the same token across retries of this submission.
          idempotency_key: this.idempotencyKey,
          owner_user_id: raw.owner_user_id,
          recipient_email: blankToNull(raw.recipient_email),
          recipient_name: blankToNull(raw.recipient_name),
          gift_message: blankToNull(raw.gift_message),
        },
        formWriteOptions(),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (card) => {
          this.submitState.finish();
          this.form.markAsPristine();
          // A new card from here on; the old token belongs to the card just
          // issued and must never be reused.
          this.idempotencyKey = newIdempotencyKey();
          if (isGiftCardApprovalOutcome(card)) {
            this.toast.success('giftCardApprovals.requested');
            void this.router.navigate(['/gift-cards', 'approvals']);
            return;
          }
          this.toast.success('giftCards.issue.success');
          this.openIssued(card);
        },
        error: (error: ApiError) => {
          this.submitState.fail(error, { form: this.form, defaultMessage: 'errors.generic' });
        },
      });
  }

  /**
   * Goes to the new card rather than back to the list: the operator almost
   * always wants the masked code they just created, and the response carries
   * the `public_id` needed to reach it.
   */
  private openIssued(card: GiftCard | undefined): void {
    if (card?.public_id) {
      void this.router.navigate(['/gift-cards', card.public_id]);
      return;
    }
    this.backToList();
  }
}

/** An empty optional field is `null`, which is what "unset" means server-side. */
function blankToNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}
