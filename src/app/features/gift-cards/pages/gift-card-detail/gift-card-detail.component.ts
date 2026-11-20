import { LifecycleCardComponent } from '@shared/components/lifecycle-card/lifecycle-card.component';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter, finalize, switchMap } from 'rxjs';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import {
  GIFT_CARD_ADJUSTMENT_PATTERN,
  GIFT_CARD_REASON_MAX_LENGTH,
  GiftCard,
  canCancelGiftCard,
  canResumeGiftCard,
  canSuspendGiftCard,
  isGiftCardApprovalOutcome,
} from '@domain/models/gift-card.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { GiftCardReasonDialogComponent, GiftCardReasonDialogData } from '../../gift-card-reason-dialog.component';
import {
  DetailHeaderComponent,
  DetailHeaderMenuDirective,
} from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import {
  DetailTabContentDirective,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { CurrencyLookup } from '@shared/utils/currency-lookup';
import { newIdempotencyKey } from '@shared/utils/idempotency';
import { PageStatus } from '@shared/utils/page-status';
import { GiftCardsApiService } from '../../services/gift-cards-api.service';
import { GIFT_CARD_PERMISSIONS } from '../../gift-cards.permissions';
import {
  giftCardStatusLabels,
  giftCardStatusVariant,
  giftCardTypeLabels,
} from '../gift-card-views';

/**
 * One gift card: what is left on it, and the three things that can be done
 * to it.
 *
 * **Suspend, cancel and adjust each carry their own permission key**, and
 * there is no `gift-cards.update` at all — a card's fields are never edited,
 * only its lifecycle and its balance move.
 *
 * **An adjustment is signed.** A negative amount claws credit back and zero is
 * refused by the request rules, so the field accepts a leading `-` where no
 * other amount on this surface does. Its idempotency key is minted per
 * submission and rotated after a success, so a retried timeout cannot apply
 * the same adjustment twice.
 */
@Component({
  selector: 'app-gift-card-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    LifecycleCardComponent,
    RouterLink,
    MoneyPipe,
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailHeaderMenuDirective,
    DetailPageComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    EntityLinkComponent,
    HasPermissionDirective,
    InfoCardComponent,
    StatusChipComponent,
  ],
  templateUrl: './gift-card-detail.component.html',
  styleUrl: './gift-card-detail.component.scss',
})
export class GiftCardDetailComponent {
  readonly overviewTabs = [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
  ];

  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(GiftCardsApiService);
  private readonly currencyLookup = inject(CurrencyLookup);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialog = inject(MatDialog);

  readonly permissions = GIFT_CARD_PERMISSIONS;
  readonly reasonMaxLength = GIFT_CARD_REASON_MAX_LENGTH;
  readonly canSuspend = canSuspendGiftCard;
  readonly canResume = canResumeGiftCard;
  readonly canCancel = canCancelGiftCard;

  readonly status = signal<PageStatus>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<GiftCard | null>(null);
  /**
   * A refetch of a gift card already on screen. Kept apart from `status`, which
   * would swap the whole page for a loading block and throw the operator back
   * to the top after every action.
   */
  readonly refreshing = signal(false);
  readonly publicId = signal<string | null>(null);

  readonly adjusting = signal(false);
  readonly adjustError = signal<string | null>(null);

  /** One token per adjustment attempt, reused across retries of that attempt. */
  private adjustmentKey = newIdempotencyKey();

  readonly statusLabels = translatedComputed(() => giftCardStatusLabels(this.i18n));
  readonly typeLabels = translatedComputed(() => giftCardTypeLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('giftCards.emptyValue'));
  readonly statusVariant = giftCardStatusVariant;

  readonly adjustForm = this.fb.group({
    amount: ['', [Validators.required, Validators.pattern(GIFT_CARD_ADJUSTMENT_PATTERN)]],
    reason: ['', [Validators.required, Validators.maxLength(GIFT_CARD_REASON_MAX_LENGTH)]],
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      // A UUID, not a number — `numericRouteId` would reject every valid id.
      const publicId = params.get('publicId');
      this.publicId.set(publicId);
      if (!publicId) {
        this.status.set('not-found');
        return;
      }
      this.load(publicId);
    });
  }

  reload(): void {
    const publicId = this.publicId();
    if (publicId) {
      this.load(publicId);
    }
  }

  backToList(): void {
    void this.router.navigate(['/gift-cards']);
  }

  currencyText(id: number): string {
    return this.currencyLookup.codeFor(id) ?? `#${id}`;
  }

  // ------------------------------------------------------------------
  // Lifecycle — two verbs, two keys
  // ------------------------------------------------------------------

  confirmLifecycle(card: GiftCard, action: 'suspend' | 'resume' | 'cancel'): void {
    const data: GiftCardReasonDialogData = {
      title: action === 'resume' ? 'giftCardApprovals.resume' : `giftCards.${action}.title`,
      body: action === 'resume' ? undefined : `giftCards.${action}.prompt`,
      bodyParams: { code: card.masked_code ?? '', balance: card.current_balance },
      confirmLabel: action === 'resume' ? 'giftCardApprovals.resume' : `giftCards.actions.${action}`,
      destructive: action === 'cancel',
    };
    this.dialog.open<GiftCardReasonDialogComponent, GiftCardReasonDialogData, string>(GiftCardReasonDialogComponent, {
      data, panelClass: 'app-dialog-panel',
    }).afterClosed().pipe(
      filter((reason): reason is string => typeof reason === 'string'),
      switchMap((reason) => this.api[action](card.public_id, reason)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (result) => {
        if (isGiftCardApprovalOutcome(result)) {
          this.toast.success('giftCardApprovals.requested');
          return;
        }
        this.toast.success(action === 'resume' ? 'giftCardApprovals.resumed' : `giftCards.${action}.success`);
        this.reload();
      },
      error: (error: ApiError) => {
        if (!this.handleMutationNotFound(error)) {
          this.toast.error(error.message || 'errors.generic');
        }
      },
    });
  }

  // ------------------------------------------------------------------
  // Adjustment — signed, audited, idempotent
  // ------------------------------------------------------------------

  adjust(): void {
    const publicId = this.publicId();
    if (!publicId || this.adjusting()) {
      return;
    }

    this.adjustForm.markAllAsTouched();
    if (this.adjustForm.invalid) {
      this.adjustError.set('giftCards.adjust.errors.invalid');
      return;
    }

    const raw = this.adjustForm.getRawValue();
    // `not_in:0,0.00` server-side; saying so here avoids the round trip.
    const amount = raw.amount.trim();
    if (amount === '' || Number(amount) === 0) {
      this.adjustError.set('giftCards.adjust.errors.zero');
      return;
    }

    this.adjustError.set(null);
    this.adjusting.set(true);

    this.api
      .adjust(
        publicId,
        {
          amount,
          reason: raw.reason.trim(),
          idempotency_key: this.adjustmentKey,
        },
        formWriteOptions(),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (card) => {
          this.adjusting.set(false);
          this.adjustForm.reset({ amount: '', reason: '' });
          // A new adjustment from here on; reusing the token would be a no-op
          // server-side and the second correction would silently not apply.
          this.adjustmentKey = newIdempotencyKey();
          if (isGiftCardApprovalOutcome(card)) {
            this.toast.success('giftCardApprovals.requested');
            return;
          }
          this.toast.success('giftCards.adjust.success');
          if (card) {
            this.record.set(card);
          } else {
            this.reload();
          }
        },
        error: (error: ApiError) => {
          this.adjusting.set(false);
          this.adjustError.set(error.message || 'errors.generic');
        },
      });
  }

  private handleMutationNotFound(error: ApiError): boolean {
    if (error.statusCode === 404) {
      this.toast.info('giftCards.detail.notFound.title');
      this.status.set('not-found');
      this.record.set(null);
      return true;
    }
    return false;
  }

  private load(publicId: string): void {
    // First paint blanks to the loading block; a refetch of a record already
    // on screen only dims it, so the page does not jump.
    if (this.record() !== null) {
      this.refreshing.set(true);
    } else {
      this.status.set('loading');
    }

    this.api
      .showRecord(publicId)
      .pipe(
        finalize(() => this.refreshing.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (card) => {
          if (!card) {
            this.status.set('not-found');
            this.record.set(null);
            return;
          }
          this.record.set(card);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            this.record.set(null);
            return;
          }
          this.errorMessage.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }
}
