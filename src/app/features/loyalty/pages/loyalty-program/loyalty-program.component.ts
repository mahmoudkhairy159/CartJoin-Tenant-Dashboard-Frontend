import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';

import { SessionStore } from '@core/auth/session.store';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { ToastService } from '@core/notifications/toast.service';
import {
  LoyaltyOutstandingPointsDisposition,
  LoyaltyOutstandingPointsDispositionValues,
} from '@domain/enums/loyalty-outstanding-points-disposition';
import { LoyaltyQualificationMetric } from '@domain/enums/loyalty-qualification-metric';
import {
  LOYALTY_CODE_MAX_LENGTH,
  LOYALTY_CODE_PATTERN,
  LOYALTY_VERSION_LIMITS,
  LoyaltyProgram,
  LoyaltyProgramVersion,
  canActivateVersion,
  windDownNeedsDeadline,
  windDownNeedsReplacement,
} from '@domain/models/loyalty.model';
import { DateTimeFieldComponent } from '@shared/components/date-time-field/date-time-field.component';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import {
  DetailTabContentDirective,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { toBackendDateTime } from '@shared/forms/date-time-input';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PageStatus } from '@shared/utils/page-status';
import { CurrencyLookupService } from '../../../currencies/services/currency-lookup.service';
import { LoyaltyApiService } from '../../services/loyalty-api.service';
import { LOYALTY_PERMISSIONS } from '../../loyalty.permissions';
import {
  dispositionLabels,
  programStatusLabels,
  programStatusVariant,
  versionColumns,
  versionStatusLabels,
  versionStatusVariant,
} from '../loyalty-views';

/**
 * The loyalty programme: its settings, its lifecycle, and its rule versions.
 *
 * ⚠️ **A store with no programme yet is indistinguishable from a broken
 * server.** `showProgram` throws `LoyaltyIneligibleException`, which declares
 * 422 but has no renderer, so it arrives as a generic **500**. This page
 * therefore does not claim to know which happened: the error state says the
 * programme may simply not be set up, offers a retry, and — for a role holding
 * `program.manage` — offers the setup form, because `update` is an upsert and
 * will create it. Guessing either way would be wrong some of the time.
 *
 * **Authoring and publishing are different grants.** Editing settings or
 * drafting a version is `program.manage`; activating a version, pausing,
 * resuming, winding down or deactivating is `program.activate`.
 */
@Component({
  selector: 'app-loyalty-program',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DateTimeFieldComponent,
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCheckboxModule,
    MatSelectModule,
    ActionButtonComponent,
    AlertComponent,
    DataTableCellDirective,
    DataTableComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    EmptyStateComponent,
    EntitySelectComponent,
    ErrorStateComponent,
    HasPermissionDirective,
    InfoCardComponent,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './loyalty-program.component.html',
  styleUrl: './loyalty-program.component.scss',
})
export class LoyaltyProgramComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(LoyaltyApiService);
  private readonly currencies = inject(CurrencyLookupService);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly toast = inject(ToastService);
  private readonly permissionService = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirm = createConfirmAction();
  private readonly settingsSubmit = createAsyncFormSubmit();
  private readonly versionSubmit = createAsyncFormSubmit();

  readonly permissions = LOYALTY_PERMISSIONS;
  readonly dispositions = LoyaltyOutstandingPointsDispositionValues;
  readonly codeMaxLength = LOYALTY_CODE_MAX_LENGTH;
  readonly limits = LOYALTY_VERSION_LIMITS;

  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly program = signal<LoyaltyProgram | null>(null);

  readonly versionStatus = signal<PageStatus>('loading');
  readonly versionError = signal('errors.generic');
  readonly versionPage = signal<Paginated<LoyaltyProgramVersion> | null>(null);
  private readonly versionPageNumber = signal(1);

  readonly settingsBusy = this.settingsSubmit.busy;
  readonly settingsError = this.settingsSubmit.formError;
  readonly versionBusy = this.versionSubmit.busy;
  readonly versionFormError = this.versionSubmit.formError;

  readonly programStatusLabelMap = translatedComputed(() => programStatusLabels(this.i18n));
  readonly versionStatusLabelMap = translatedComputed(() => versionStatusLabels(this.i18n));
  readonly dispositionLabelMap = translatedComputed(() => dispositionLabels(this.i18n));
  readonly versionColumnDefs = translatedComputed(() => versionColumns(this.i18n, this.locale));
  readonly dash = translatedComputed(() => this.i18n.instant('loyalty.emptyValue'));
  readonly versionVariant = versionStatusVariant;
  readonly programVariant = programStatusVariant;
  readonly canActivate = canActivateVersion;

  readonly tabs = computed(() => [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
    {
      id: 'versions',
      labelKey: 'loyalty.versions.title',
      icon: 'ri-git-branch-line',
      count: this.versionPage()?.pagination.total ?? null,
    },
  ]);

  /** Shown when the programme could not be read — see the class note. */
  readonly canSetUp = computed(() =>
    this.permissionService.has(this.session.tenantAdmin()?.role, this.permissions.programManage),
  );

  readonly currencySource: EntitySelectSource = (query) =>
    this.currencies.activeCurrencies({ search: query.search, per_page: query.per_page });

  readonly settingsForm = this.fb.group({
    code: [
      '',
      [Validators.maxLength(LOYALTY_CODE_MAX_LENGTH), Validators.pattern(LOYALTY_CODE_PATTERN)],
    ],
    currency_id: this.fb.control<number | null>(null),
    timezone: this.fb.control<string>(''),
  });

  /**
   * A new rule version.
   *
   * Only the four ratio fields are required; everything else is `sometimes`,
   * so an omitted control is simply not sent rather than sent as a zero.
   */
  readonly versionForm = this.fb.group({
    earn_numerator: this.fb.control<number>(1, [Validators.required, Validators.min(1)]),
    earn_denominator: this.fb.control<number>(1, [Validators.required, Validators.min(1)]),
    value_numerator: this.fb.control<number>(1, [Validators.required, Validators.min(1)]),
    value_denominator: this.fb.control<number>(1, [Validators.required, Validators.min(1)]),
    minimum_redemption_points: this.fb.control<number | null>(null, Validators.min(1)),
    redemption_increment: this.fb.control<number | null>(null, Validators.min(1)),
    percentage_cap: this.fb.control<string>(''),
    expiry_days: this.fb.control<number | null>(null, Validators.min(1)),
    reservation_ttl_minutes: this.fb.control<number | null>(null, [
      Validators.min(LOYALTY_VERSION_LIMITS.minReservationMinutes),
      Validators.max(LOYALTY_VERSION_LIMITS.maxReservationMinutes),
    ]),
    adjustment_threshold_points: this.fb.control<number | null>(null, Validators.min(0)),
    first_order_bonus_points: this.fb.control<number | null>(null, [Validators.min(0), Validators.max(2147483647)]),
    maker_checker_required: this.fb.control(true),
    tenant_funded: this.fb.control(true),
    stacking_allowed: this.fb.control(false),
  });

  readonly windDownForm = this.fb.group({
    outstanding_points_disposition: this.fb.control<LoyaltyOutstandingPointsDisposition>(
      LoyaltyOutstandingPointsDisposition.REDEEM_DURING_WIND_DOWN,
    ),
    wind_down_ends_at: this.fb.control<string>(''),
    replacement_program: this.fb.control<string>(''),
  });

  readonly windDownNeedsDeadline = computed(() =>
    windDownNeedsDeadline(this.windDownDisposition()),
  );
  readonly windDownNeedsReplacement = computed(() =>
    windDownNeedsReplacement(this.windDownDisposition()),
  );
  private readonly windDownDisposition = signal<LoyaltyOutstandingPointsDisposition | null>(
    LoyaltyOutstandingPointsDisposition.REDEEM_DURING_WIND_DOWN,
  );

  readonly windDownError = signal<string | null>(null);
  readonly windDownOpen = signal(false);

  constructor() {
    this.load();

    this.windDownForm.controls.outstanding_points_disposition.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => this.windDownDisposition.set(value));
  }

  reload(): void {
    this.load();
  }

  // ------------------------------------------------------------------
  // Settings — `program.manage`
  // ------------------------------------------------------------------

  submitSettings(): void {
    if (!this.settingsSubmit.begin(this.settingsForm)) {
      return;
    }

    const raw = this.settingsForm.getRawValue();
    // Every field is `sometimes`, so a blank control is omitted rather than
    // sent as an empty string — the upsert keeps what is already stored.
    const payload = {
      ...(raw.code.trim() ? { code: raw.code.trim() } : {}),
      ...(raw.currency_id !== null ? { currency_id: raw.currency_id } : {}),
      ...(raw.timezone.trim() ? { timezone: raw.timezone.trim() } : {}),
    };

    this.api
      .updateProgram(payload, formWriteOptions())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.settingsSubmit.finish();
          this.settingsForm.markAsPristine();
          this.toast.success('loyalty.program.saved');
          this.load();
        },
        error: (error: ApiError) => {
          this.settingsSubmit.fail(error, {
            form: this.settingsForm,
            defaultMessage: 'errors.generic',
          });
        },
      });
  }

  // ------------------------------------------------------------------
  // Lifecycle — `program.activate`
  // ------------------------------------------------------------------

  confirmPause(): void {
    this.runLifecycle('pause', () => this.api.pauseProgram());
  }

  confirmResume(): void {
    this.runLifecycle('resume', () => this.api.resumeProgram());
  }

  confirmDeactivate(): void {
    this.runLifecycle('deactivate', () => this.api.deactivateProgram(), true);
  }

  openWindDown(): void {
    this.windDownOpen.set(true);
  }

  closeWindDown(): void {
    this.windDownOpen.set(false);
    this.windDownError.set(null);
  }

  /**
   * Winding down is the only lifecycle move with a body: what happens to the
   * points customers still hold. The two conditional fields are mirrored from
   * `BeginProgramWindDownRequest` so the operator is told before the round trip.
   */
  submitWindDown(): void {
    const raw = this.windDownForm.getRawValue();

    if (this.windDownNeedsDeadline() && !raw.wind_down_ends_at.trim()) {
      this.windDownError.set('loyalty.program.windDown.errors.deadlineRequired');
      return;
    }
    if (this.windDownNeedsReplacement() && !raw.replacement_program.trim()) {
      this.windDownError.set('loyalty.program.windDown.errors.replacementRequired');
      return;
    }

    this.windDownError.set(null);
    this.confirm.run(
      {
        title: 'loyalty.program.windDown.title',
        body: 'loyalty.program.windDown.prompt',
        confirmLabel: 'loyalty.program.windDown.confirm',
        destructive: true,
      },
      () =>
        this.api.windDownProgram(
          {
            outstanding_points_disposition: raw.outstanding_points_disposition,
            wind_down_ends_at: this.windDownNeedsDeadline()
              ? toBackendDateTime(raw.wind_down_ends_at)
              : null,
            replacement_program: this.windDownNeedsReplacement()
              ? raw.replacement_program.trim()
              : null,
          },
          formWriteOptions(),
        ),
      {
        success: 'loyalty.program.windDown.success',
        onSuccess: () => {
          this.closeWindDown();
          this.load();
        },
      },
    );
  }

  // ------------------------------------------------------------------
  // Versions
  // ------------------------------------------------------------------

  applyVersionPage(event: { page: number; per_page: number }): void {
    this.versionPageNumber.set(event.page);
    this.loadVersions();
  }

  retryVersions(): void {
    this.loadVersions();
  }

  submitVersion(): void {
    if (!this.versionSubmit.begin(this.versionForm)) {
      return;
    }

    const raw = this.versionForm.getRawValue();

    this.api
      .createVersion(
        {
          earn_numerator: raw.earn_numerator,
          earn_denominator: raw.earn_denominator,
          value_numerator: raw.value_numerator,
          value_denominator: raw.value_denominator,
          ...(raw.minimum_redemption_points !== null
            ? { minimum_redemption_points: raw.minimum_redemption_points }
            : {}),
          ...(raw.redemption_increment !== null
            ? { redemption_increment: raw.redemption_increment }
            : {}),
          ...(raw.percentage_cap.trim() ? { percentage_cap: raw.percentage_cap.trim() } : {}),
          ...(raw.reservation_ttl_minutes !== null
            ? { reservation_ttl_minutes: raw.reservation_ttl_minutes }
            : {}),
          ...(raw.adjustment_threshold_points !== null
            ? { adjustment_threshold_points: raw.adjustment_threshold_points }
            : {}),
          // `expiry_days` is `nullable`, so null is a real value here: it means
          // points that never expire, not an omitted field.
          expiry_days: raw.expiry_days,
          qualification_metric: LoyaltyQualificationMetric.ROLLING_POINTS,
          // The request wants `0 | 1` integers, not booleans.
          maker_checker_required: raw.maker_checker_required ? 1 : 0,
          tenant_funded: raw.tenant_funded ? 1 : 0,
          stacking_allowed: raw.stacking_allowed ? 1 : 0,
          first_order_bonus_enabled: (raw.first_order_bonus_points ?? 0) > 0 ? 1 : 0,
          first_order_bonus_points: raw.first_order_bonus_points ?? 0,
        },
        formWriteOptions(),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.versionSubmit.finish();
          this.versionForm.markAsPristine();
          this.toast.success('loyalty.versions.created');
          this.loadVersions();
        },
        error: (error: ApiError) => {
          this.versionSubmit.fail(error, {
            form: this.versionForm,
            defaultMessage: 'errors.generic',
          });
        },
      });
  }

  confirmActivateVersion(version: LoyaltyProgramVersion): void {
    this.confirm.run(
      {
        title: 'loyalty.versions.activate.title',
        body: 'loyalty.versions.activate.prompt',
        bodyParams: { version: `v${version.version_number}` },
        confirmLabel: 'loyalty.versions.activate.confirm',
        destructive: false,
      },
      () => this.api.activateVersion(version.public_id),
      {
        success: 'loyalty.versions.activate.success',
        onSuccess: () => {
          this.loadVersions();
          this.load();
        },
      },
    );
  }

  private runLifecycle(
    action: 'pause' | 'resume' | 'deactivate',
    call: () => ReturnType<LoyaltyApiService['pauseProgram']>,
    destructive = false,
  ): void {
    this.confirm.run(
      {
        title: `loyalty.program.${action}.title`,
        body: `loyalty.program.${action}.prompt`,
        confirmLabel: `loyalty.program.${action}.confirm`,
        destructive,
      },
      call,
      {
        success: `loyalty.program.${action}.success`,
        onSuccess: () => this.load(),
      },
    );
  }

  private load(): void {
    this.status.set('loading');

    this.api
      .showProgram()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (program) => {
          this.program.set(program ?? null);
          this.status.set(program ? 'ready' : 'error');
          if (program) {
            this.settingsForm.patchValue({ code: program.code ?? '' });
            this.settingsForm.markAsPristine();
            this.loadVersions();
          }
        },
        error: (error: ApiError) => {
          // Could be "no programme yet" or a genuine failure — the API gives
          // the same 500 for both, so the template offers both paths.
          this.loadError.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }

  private loadVersions(): void {
    this.versionStatus.set('loading');

    this.api
      .listVersions({ page: this.versionPageNumber() })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          this.versionPage.set(page ?? null);
          this.versionStatus.set('ready');
        },
        error: (error: ApiError) => {
          this.versionError.set(error.message || 'errors.generic');
          this.versionStatus.set('error');
        },
      });
  }
}
