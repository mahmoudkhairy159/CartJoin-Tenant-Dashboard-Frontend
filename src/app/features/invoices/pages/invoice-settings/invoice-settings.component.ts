import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatDialog } from '@angular/material/dialog';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, of, tap } from 'rxjs';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import {
  InvoiceNumberingReset,
  InvoiceNumberingResetValues,
} from '@domain/enums/invoice-numbering-reset';
import { InvoiceSettings, InvoiceSettingsPayload } from '@domain/models/invoice.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import {
  ConfirmDialogComponent,
  ConfirmDialogData,
} from '@shared/components/confirm-dialog/confirm-dialog.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PageStatus } from '@shared/utils/page-status';
import { INVOICE_SETTINGS_PERMISSIONS } from '../../invoices.permissions';
import { InvoicesApiService } from '../../services/invoices-api.service';

/**
 * What goes on the store's invoices.
 *
 * A singleton: one row per store, created on first read, so this screen never
 * shows a not-found state.
 *
 * ⚠️ **`logo_path` is a storage path, not a URL, and there is no upload route
 * on this guard.** The field is offered as text because that is the only way to
 * set it, and the hint says so — pretending otherwise would suggest a file
 * picker that does not exist.
 *
 * ⚠️ **`billing_address` is not editable here.** The backend validates it only
 * as "an array" — no shape, no keys, nothing that says what a correct value
 * looks like — and it is stamped onto every invoice as `issuer_snapshot`.
 * Offering a free-form editor for a field that ends up on a legal document
 * would invite a guess to be frozen into the record. It is omitted from the
 * payload entirely, and since every field is `sometimes`, omitting it leaves
 * the stored value untouched.
 */
@Component({
  selector: 'app-invoice-settings',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatSelectModule,
    ActionButtonComponent,
    AlertComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
  ],
  templateUrl: './invoice-settings.component.html',
  styles: `
    .invoice-settings__numbering {
      --mat-form-field-outlined-container-shape: var(--appRadiusControl);
      --mat-form-field-outlined-outline-color: var(--appControlBorderColor);
      --mat-form-field-outlined-hover-outline-color: var(--appHeadingColor);
      --mat-form-field-outlined-focus-outline-color: var(--appFocusRingColor);
      --mat-select-enabled-trigger-text-color: var(--appHeadingColor);
    }
  `,
})
export class InvoiceSettingsComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(InvoicesApiService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);
  private readonly submitState = createAsyncFormSubmit();

  readonly permissionsMap = INVOICE_SETTINGS_PERMISSIONS;
  readonly resetOptions = InvoiceNumberingResetValues;

  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;
  readonly activeReset = signal<InvoiceNumberingReset | null>(null);
  readonly numberingEffectiveOn = signal<string | null>(null);
  /** The reset value the form was loaded with; the confirm guard compares against it. */
  private loadedReset: InvoiceNumberingReset | null = null;
  /** True while the numbering-reset confirm dialog is open; blocks re-entry. */
  readonly confirmOpen = signal(false);

  readonly resetLabels = translatedComputed<Readonly<Record<number, string>>>(() =>
    Object.fromEntries(
      InvoiceNumberingResetValues.map((value) => [
        value,
        this.i18n.instant(`invoiceSettings.numberingReset.${value}`),
      ]),
    ),
  );

  readonly form = this.fb.group({
    numbering_reset: this.fb.control<InvoiceNumberingReset>(InvoiceNumberingReset.MONTHLY),
    due_days: this.fb.control<number | null>(null, [Validators.min(0), Validators.max(65535)]),
    legal_name: this.fb.control<string>('', Validators.maxLength(255)),
    tax_registration_number: this.fb.control<string>('', Validators.maxLength(255)),
    footer_terms: this.fb.control<string>(''),
    logo_path: this.fb.control<string>('', Validators.maxLength(255)),
  });

  constructor() {
    this.load();
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  reload(): void {
    this.load();
  }

  submit(): void {
    // Validation comes first: an invalid form must show its own field errors
    // rather than a numbering confirmation that would silently save nothing.
    // Re-entry is ignored while the confirm dialog (or a save) is in flight,
    // so a double click cannot stack two dialogs.
    if (this.busy() || this.confirmOpen()) {
      return;
    }
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }
    const raw = this.form.getRawValue();
    // The backend ignores an unchanged numbering_reset and schedules a real
    // legal change only when the value differs, so the confirmation is asked
    // exactly when the operator alters the loaded value — re-submitting a
    // change that is already pending (scheduled, not yet effective) is a
    // no-op server-side and saves the rest of the form without re-asking.
    if (this.loadedReset !== null && raw.numbering_reset !== this.loadedReset) {
      const data: ConfirmDialogData = {
        title: 'invoiceSettings.numberingResetConfirm.title',
        body: 'invoiceSettings.numberingResetConfirm.body',
        bodyParams: { reset: this.resetLabels()[raw.numbering_reset] ?? raw.numbering_reset },
        confirmLabel: 'invoiceSettings.save',
      };
      this.confirmOpen.set(true);
      this.dialog
        .open<ConfirmDialogComponent, ConfirmDialogData, boolean>(ConfirmDialogComponent, {
          data,
          panelClass: 'app-dialog-panel',
        })
        .afterClosed()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe((confirmed) => {
          this.confirmOpen.set(false);
          if (confirmed) {
            this.save(raw);
          }
        });
      return;
    }
    this.save(raw);
  }

  private save(raw: {
    numbering_reset: InvoiceNumberingReset;
    due_days: number | null;
    legal_name: string;
    tax_registration_number: string;
    footer_terms: string;
    logo_path: string;
  }): void {
    if (!this.submitState.begin(this.form)) {
      return;
    }

    const payload: InvoiceSettingsPayload = {
      numbering_reset: raw.numbering_reset,
      due_days: raw.due_days,
      legal_name: raw.legal_name || null,
      tax_registration_number: raw.tax_registration_number || null,
      footer_terms: raw.footer_terms || null,
      logo_path: raw.logo_path || null,
      // `billing_address` is deliberately not sent: every field is `sometimes`,
      // so omitting it leaves the stored value alone rather than clearing it.
    };

    this.api
      .updateSettings(payload, formWriteOptions())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (settings) => {
          this.submitState.finish();
          this.toast.success('invoiceSettings.saved');
          if (settings) {
            this.patch(settings);
          }
        },
        error: (error: ApiError) => {
          this.submitState.fail(error, { form: this.form, defaultMessage: 'errors.generic' });
        },
      });
  }

  private load(): void {
    this.status.set('loading');

    this.api
      .settings()
      .pipe(
        tap((settings) => {
          if (settings) {
            this.patch(settings);
          }
          this.status.set('ready');
        }),
        catchError((error: ApiError) => {
          this.loadError.set(error.message || 'errors.generic');
          this.status.set('error');
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  private patch(settings: InvoiceSettings): void {
    this.activeReset.set(settings.active_numbering_reset ?? settings.numbering_reset);
    this.numberingEffectiveOn.set(settings.numbering_reset_effective_on ?? null);
    const loadedReset = settings.numbering_reset ?? InvoiceNumberingReset.MONTHLY;
    this.loadedReset = loadedReset;
    this.form.patchValue({
      numbering_reset: loadedReset,
      due_days: settings.due_days,
      legal_name: settings.legal_name ?? '',
      tax_registration_number: settings.tax_registration_number ?? '',
      footer_terms: settings.footer_terms ?? '',
      logo_path: settings.logo_path ?? '',
    });
    this.form.markAsPristine();
  }
}
