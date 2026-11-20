import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  LOCALE_ID,
  signal,
} from '@angular/core';
import { MoneyPipe, formatMoney } from '@shared/pipes/money.pipe';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { WalletReconciliationCase, canResolveCase, enumValue } from '@domain/models/wallet.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import {
  DetailTabContentDirective,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { JsonViewerComponent } from '@shared/components/json-viewer/json-viewer.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { newIdempotencyKey } from '@shared/utils/idempotency';
import { PageStatus } from '@shared/utils/page-status';
import { WalletApiService } from '../../services/wallet-api.service';
import { WALLET_PERMISSIONS } from '../../wallet.permissions';
import {
  caseStatusLabels,
  caseStatusVariant,
  caseTypeLabels,
  chipValue,
  severityLabels,
  severityVariant,
} from '../wallet-views';

/** `resolution_note` is validated inline by the controller: `required|string`. */
const RESOLUTION_NOTE_MAX_LENGTH = 2000;

/** Review the evidence and issue a command against the displayed case revision. */
@Component({
  selector: 'app-wallet-case-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    MoneyPipe,
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    ActionButtonComponent,
    AlertComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    HasPermissionDirective,
    InfoCardComponent,
    JsonViewerComponent,
    StatusChipComponent,
  ],
  templateUrl: './wallet-case-detail.component.html',
  styleUrl: './wallet-case-detail.component.scss',
})
export class WalletCaseDetailComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(WalletApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly resolveSubmit = createAsyncFormSubmit();

  readonly permissions = WALLET_PERMISSIONS;
  readonly noteMaxLength = RESOLUTION_NOTE_MAX_LENGTH;

  readonly status = signal<PageStatus>('loading');
  /**
   * A refetch of a case already on screen dims the body instead of replacing
   * it, so resolving one does not throw the reader back to the top.
   */
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<WalletReconciliationCase | null>(null);
  private readonly publicId = signal<string | null>(null);

  readonly statusLabels = translatedComputed(() => caseStatusLabels(this.i18n));
  readonly typeLabels = translatedComputed(() => caseTypeLabels(this.i18n));
  readonly severityLabelMap = translatedComputed(() => severityLabels(this.i18n));
  readonly dash = translatedComputed(() => this.i18n.instant('wallet.emptyValue'));
  readonly statusVariant = caseStatusVariant;
  readonly severityVariantOf = severityVariant;
  readonly chip = chipValue;

  readonly resolveBusy = this.resolveSubmit.busy;
  readonly resolveError = this.resolveSubmit.formError;
  readonly resolveOpen = signal(false);

  readonly overviewTabs = [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
  ];

  readonly canResolve = computed(() => canResolveCase(enumValue(this.record()?.status)));

  readonly amountRows = computed(() => {
    const record = this.record();
    if (!record) {
      return [];
    }

    return [
      {
        label: this.i18n.instant('wallet.cases.fields.expected'),
        format: 'money' as const,
        value: formatMoney(record.expected_amount, this.locale, null, this.dash()),
      },
      {
        label: this.i18n.instant('wallet.cases.fields.actual'),
        format: 'money' as const,
        value: formatMoney(record.actual_amount, this.locale, null, this.dash()),
      },
    ];
  });

  readonly action = signal('verify');
  private intent?: { signature: string; key: string };
  readonly resolveForm = this.fb.group({
    assigned_to: this.fb.control<number | null>(null),
    reason_code: '',
    resolution_note: ['', Validators.maxLength(RESOLUTION_NOTE_MAX_LENGTH)],
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.closeResolve();
      this.intent = undefined;
      this.publicId.set(params.get('id'));
      this.reload();
    });
  }

  backToList(): void {
    void this.router.navigate(['/wallet/reconciliation-cases']);
  }

  reload(): void {
    const id = this.publicId();
    if (!id) {
      this.refreshing.set(false);
      this.status.set('not-found');
      return;
    }

    const isRefresh = this.record()?.public_id === id;
    if (isRefresh) {
      this.refreshing.set(true);
    } else {
      this.record.set(null);
      this.status.set('loading');
    }

    this.api
      .showCase(id)
      .pipe(
        finalize(() => this.refreshing.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (record) => {
          if (id !== this.publicId()) return;
          if (!record) {
            this.status.set('not-found');
            return;
          }
          this.record.set(record);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          if (id !== this.publicId()) return;
          if (error.statusCode === 404) {
            this.status.set('not-found');
            return;
          }
          this.errorMessage.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }

  openResolve(): void {
    this.resolveOpen.set(true);
  }

  closeResolve(): void {
    this.resolveOpen.set(false);
    this.resolveForm.reset();
  }

  submitResolve(): void {
    const id = this.publicId();
    if (!id || id !== this.record()?.public_id || !this.resolveSubmit.begin(this.resolveForm)) {
      return;
    }

    const raw = this.resolveForm.getRawValue();
    const action = this.action();
    const payload: Record<string, unknown> = { revision: this.record()?.revision, note: raw.resolution_note.trim() };
    if (action === 'assign' && raw.assigned_to) payload['assigned_to'] = raw.assigned_to;
    if (action === 'compensation-request') {
      const compensation = this.record()?.compensation;
      if (!compensation) { this.resolveSubmit.finish(); this.reload(); return; }
      Object.assign(payload, compensation, { reason_code: raw.reason_code.trim() });
    }
    const signature = JSON.stringify([id, action, payload]);
    if (this.intent?.signature !== signature) this.intent = { signature, key: newIdempotencyKey() };
    this.api.caseAction(id, action, { ...payload, request_key: this.intent.key })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.resolveSubmit.finish();
          if (id !== this.publicId()) return;
          this.intent = undefined;
          this.toast.success('walletOps.saved');
          this.closeResolve();
          if (updated?.case) this.record.set(updated.case);
          this.reload();
        },
        error: (error: ApiError) => {
          if (id !== this.publicId()) { this.resolveSubmit.finish(); return; }
          if (error.statusCode === 409) this.reload();
          this.resolveSubmit.fail(error, {
            form: this.resolveForm,
            defaultMessage: 'errors.generic',
          });
        },
      });
  }
}
