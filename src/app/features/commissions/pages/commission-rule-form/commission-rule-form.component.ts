import { DropdownOption } from '@domain/models/dropdown-option.model';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import {
  CommissionRuleStatus,
  CommissionRuleStatusValues,
} from '@domain/enums/commission-rule-status';
import { CommissionRuleType, CommissionRuleTypeValues } from '@domain/enums/commission-rule-type';
import {
  COMMISSION_MONEY_PATTERN,
  CommissionRule,
  CommissionRulePayload,
  CommissionRuleScopeKind,
  ruleScopeKind,
} from '@domain/models/commission.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { CategoriesApiService } from '../../../categories/services/categories-api.service';
import { ProductsApiService } from '../../../products/services/products-api.service';
import { TenantVendorsApiService } from '../../../tenant-vendors/services/tenant-vendors-api.service';
import { CurrencyLookupService } from '@features/currencies/services/currency-lookup.service';
import { commissionUtcInput, commissionUtcTimestamp } from '../../models/commission-effective-time';
import { CommissionsApiService } from '../../services/commissions-api.service';
import { ruleTypeLabels } from '../commission-views';

const SCOPE_KINDS: readonly CommissionRuleScopeKind[] = ['tenant', 'vendor', 'category', 'product'];

/**
 * Create or edit a commission rule.
 *
 * ⚠️ **A rule has at most one scope.** `withValidator` rejects any payload with
 * more than one of `vendor_id`, `product_id` and `category_id` set, and reports
 * it on a synthetic `scope` field that matches no control — so the form asks
 * for a scope *kind* first and sends exactly one id, or none for the
 * tenant-wide default.
 *
 * The priority decides which rule wins when two could apply; the cascade
 * itself is the backend's, and the captured commission's `resolution_trace`
 * says which layer answered.
 */
@Component({
  selector: 'app-commission-rule-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    MatSelectModule,
    ActionButtonComponent,
    AlertComponent,
    EntitySelectComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    NotFoundStateComponent,
  ],
  templateUrl: './commission-rule-form.component.html',
  styleUrl: './commission-rule-form.component.scss',
})
export class CommissionRuleFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(CommissionsApiService);
  private readonly currencies = inject(CurrencyLookupService);
  private readonly vendors = inject(TenantVendorsApiService);
  private readonly categories = inject(CategoriesApiService);
  private readonly products = inject(ProductsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  readonly scopeKinds = SCOPE_KINDS;
  readonly types = CommissionRuleTypeValues;
  readonly statuses = CommissionRuleStatusValues;
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  readonly selected_vendor_id = signal<DropdownOption | null>(null);
  readonly selected_category_id = signal<DropdownOption | null>(null);
  readonly selected_product_id = signal<DropdownOption | null>(null);
  readonly status = signal<PageStatus>('ready');
  readonly loadError = signal('errors.generic');
  private readonly recordId = signal<number | null>(null);
  readonly scopeKind = signal<CommissionRuleScopeKind>('tenant');

  readonly bulk = this.route.snapshot.data?.['bulk'] === true;
  readonly batch = signal<readonly CommissionRulePayload[]>([]);
  readonly bulkErrors = signal<readonly string[]>([]);
  readonly maxBatch = 100;
  readonly locked = signal(false);
  readonly scopeLocked = signal(false);
  private readonly predecessorId = numericRouteId(
    this.route.snapshot.queryParamMap?.get('replaceRule') ?? null,
  );
  readonly percentage = CommissionRuleType.PERCENTAGE;
  private originalLegacyFixed = false;

  readonly isCreateMode = computed(() => this.recordId() === null);
  readonly titleKey = computed(() =>
    this.bulk
      ? 'commissions.rules.bulk.title'
      : this.isCreateMode()
        ? 'commissions.rules.form.createTitle'
        : 'commissions.rules.form.editTitle',
  );

  readonly typeLabelMap = translatedComputed(() => ruleTypeLabels(this.i18n));
  readonly scopeLabels = translatedComputed<Record<string, string>>(() =>
    Object.fromEntries(
      SCOPE_KINDS.map((kind) => [kind, this.i18n.instant(`commissions.scopes.${kind}`)]),
    ),
  );
  readonly statusLabelMap = translatedComputed<Record<string, string>>(() =>
    Object.fromEntries(
      CommissionRuleStatusValues.map((value) => [
        value,
        this.i18n.instant(`commissions.ruleStatuses.${value}`),
      ]),
    ),
  );

  readonly vendorSource: EntitySelectSource = this.vendors.pickerSource;

  readonly categorySource: EntitySelectSource = this.categories.pickerSource;

  readonly productSource: EntitySelectSource = this.products.pickerSource;
  readonly currencySource: EntitySelectSource = (query) =>
    this.currencies.activeCurrencies({ search: query.search, per_page: query.per_page });

  readonly form = this.fb.group({
    type: this.fb.control<CommissionRuleType>(CommissionRuleType.PERCENTAGE, Validators.required),
    value: ['', [Validators.required, Validators.pattern(COMMISSION_MONEY_PATTERN)]],
    priority: this.fb.control<number | null>(null, Validators.min(0)),
    status: this.fb.control<CommissionRuleStatus>(CommissionRuleStatus.ACTIVE),
    vendor_id: this.fb.control<number | null>(null),
    category_id: this.fb.control<number | null>(null),
    product_id: this.fb.control<number | null>(null),
    currency_id: this.fb.control<number | null>(null, Validators.min(1)),
    fixed_amount: ['', Validators.pattern(COMMISSION_MONEY_PATTERN)],
    minimum_amount: ['', Validators.pattern(COMMISSION_MONEY_PATTERN)],
    effective_from: [''],
    effective_until: [''],
    replaces_rule_id: this.fb.control<number | null>(null, [
      Validators.min(1),
      Validators.pattern(/^\d+$/),
    ]),
  });

  constructor() {
    this.form.controls.type.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((type) => {
        if (this.locked()) return;
        const flat = this.form.controls.fixed_amount;
        if (type === CommissionRuleType.FIXED) flat.disable({ emitEvent: false });
        else flat.enable({ emitEvent: false });
      });

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.recordId.set(numericRouteId(params.get('id')));
      this.reload();
    });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty || this.batch().length > 0;
  }

  backToList(): void {
    void this.router.navigate(['/commission-rules']);
  }

  /** Switching scope clears the other two ids, so only one can ever be sent. */
  selectScope(kind: CommissionRuleScopeKind): void {
    if (this.scopeLocked()) return;
    this.scopeKind.set(kind);
    this.form.patchValue({
      vendor_id: kind === 'vendor' ? this.form.controls.vendor_id.value : null,
      category_id: kind === 'category' ? this.form.controls.category_id.value : null,
      product_id: kind === 'product' ? this.form.controls.product_id.value : null,
    });
    this.form.markAsDirty();
  }

  reload(): void {
    const id = this.recordId() ?? this.predecessorId;
    if (id === null) {
      this.status.set('ready');
      return;
    }

    this.status.set('loading');
    this.api
      .showRule(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (rule) => {
          if (!rule) {
            this.status.set('not-found');
            return;
          }
          this.patch(rule);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            return;
          }
          this.loadError.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }

  submit(): void {
    if (this.locked()) return;
    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    const payload = this.payload();
    if (payload === null) {
      this.submitState.finish();
      return;
    }

    if (this.bulk) {
      if (this.batch().length < this.maxBatch) {
        this.batch.update((batch) => [...batch, payload]);
        this.bulkErrors.set([]);
        this.form.markAsPristine();
      }
      this.submitState.finish();
      return;
    }

    const id = this.recordId();
    const request =
      id === null
        ? this.api.createRule(payload, formWriteOptions())
        : this.api.updateRule(id, payload, formWriteOptions());

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () =>
        this.saved(id === null ? 'commissions.rules.created' : 'commissions.rules.updated'),
      error: (error: ApiError) => this.showFailure(error),
    });
  }

  removeFromBatch(index: number): void {
    this.batch.update((batch) => batch.filter((_, rowIndex) => rowIndex !== index));
    this.bulkErrors.set([]);
  }

  applyBatch(): void {
    const rules = this.batch();
    if (!rules.length || this.form.dirty || !this.submitState.beginRequest()) return;
    this.bulkErrors.set([]);

    this.api
      .createRules(rules, formWriteOptions())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.saved('commissions.rules.bulk.saved'),
        error: (error: ApiError) => this.showFailure(error),
      });
  }

  batchScope(rule: CommissionRulePayload): string {
    if (rule.vendor_id != null) return this.scopeLabels()['vendor'] + ' #' + rule.vendor_id;
    if (rule.product_id != null) return this.scopeLabels()['product'] + ' #' + rule.product_id;
    if (rule.category_id != null) return this.scopeLabels()['category'] + ' #' + rule.category_id;
    return this.scopeLabels()['tenant'] ?? '';
  }

  private payload(): CommissionRulePayload | null {
    const raw = this.form.getRawValue();
    const kind = this.scopeKind();
    if (kind !== 'tenant' && this.scopeIdFor(kind) === null) {
      return this.invalid('scopeRequired');
    }

    const fixed = raw.type === CommissionRuleType.FIXED;
    const flat = fixed ? null : raw.fixed_amount.trim() || null;
    const minimum = raw.minimum_amount.trim() || null;
    if (
      raw.currency_id === null &&
      ((fixed && !this.originalLegacyFixed) || flat !== null || minimum !== null)
    ) {
      return this.invalid('currencyRequired');
    }

    const from = commissionUtcTimestamp(raw.effective_from);
    const until = commissionUtcTimestamp(raw.effective_until);
    if (
      (raw.effective_from && !from) ||
      (raw.effective_until && !until) ||
      (from && until && from >= until)
    ) {
      return this.invalid('windowInvalid');
    }
    if (this.isCreateMode() && raw.replaces_rule_id !== null && from === null) {
      return this.invalid('replacementStart');
    }

    return {
      type: raw.type,
      value: raw.value.trim(),
      priority: raw.priority,
      status: raw.status,
      vendor_id: kind === 'vendor' ? raw.vendor_id : null,
      category_id: kind === 'category' ? raw.category_id : null,
      product_id: kind === 'product' ? raw.product_id : null,
      currency_id: raw.currency_id,
      fixed_amount: flat,
      minimum_amount: minimum,
      effective_from: from,
      effective_until: until,
      ...(this.isCreateMode() && raw.replaces_rule_id !== null
        ? { replaces_rule_id: raw.replaces_rule_id }
        : {}),
    };
  }

  private invalid(key: string): null {
    this.submitState.setFormError('commissions.rules.form.errors.' + key);
    return null;
  }

  private saved(message: string): void {
    this.submitState.finish();
    this.batch.set([]);
    this.form.markAsPristine();
    this.toast.success(message);
    this.backToList();
  }

  private showFailure(error: ApiError): void {
    this.submitState.fail(error, { defaultMessage: 'errors.generic' });
    if (error.statusCode !== 422 || !error.errors) return;

    const messages = Object.entries(error.errors).flatMap(([field, messages]) => {
      const index = /^rules\.(\d+)/.exec(field)?.[1];
      return index === undefined
        ? messages
        : messages.map(
            (message) =>
              this.i18n.instant('commissions.rules.bulk.row', { number: Number(index) + 1 }) +
              ' · ' +
              message,
          );
    });
    if (this.bulk && messages.length) {
      this.bulkErrors.set(messages);
      this.submitState.setFormError(null);
    } else if (messages.length) {
      this.submitState.setFormError(messages[0] ?? 'errors.generic');
    }
  }

  private scopeIdFor(kind: CommissionRuleScopeKind): number | null {
    switch (kind) {
      case 'vendor':
        return this.form.controls.vendor_id.value;
      case 'category':
        return this.form.controls.category_id.value;
      case 'product':
        return this.form.controls.product_id.value;
      default:
        return null;
    }
  }

  private patch(rule: CommissionRule): void {
    this.selected_vendor_id.set(
      rule.vendor_id != null && rule.vendor_name
        ? { id: rule.vendor_id!, name: rule.vendor_name! }
        : null,
    );
    this.selected_category_id.set(
      rule.category_id != null && rule.category_name
        ? { id: rule.category_id!, name: rule.category_name! }
        : null,
    );
    this.selected_product_id.set(
      rule.product_id != null && rule.product_name
        ? { id: rule.product_id!, name: rule.product_name! }
        : null,
    );
    this.scopeKind.set(ruleScopeKind(rule));
    const replacement = this.isCreateMode() && this.predecessorId !== null;
    const locked =
      !replacement &&
      (rule.window_status === 'ended' ||
        (rule.window_status === 'effective' &&
          (rule.effective_from != null || rule.effective_until != null)));
    this.locked.set(locked);
    this.scopeLocked.set(
      locked || replacement || rule.replaces_rule_id != null || !!rule.has_successor,
    );
    if (locked) {
      this.form.disable();
    } else {
      this.form.enable();
      if (this.scopeLocked()) {
        for (const field of [
          'vendor_id',
          'product_id',
          'category_id',
          'currency_id',
          'priority',
          'status',
        ] as const) {
          this.form.controls[field].disable();
        }
      }
      if (!replacement && this.scopeLocked()) {
        this.form.controls.effective_from.disable();
        if (rule.has_successor) this.form.controls.effective_until.disable();
      }
      if (replacement) this.form.controls.replaces_rule_id.disable();
    }

    this.originalLegacyFixed =
      !replacement && rule.type === CommissionRuleType.FIXED && rule.currency_id == null;
    this.form.patchValue({
      type: (rule.type as CommissionRuleType) ?? CommissionRuleType.PERCENTAGE,
      value: rule.value,
      priority: rule.priority,
      status: replacement
        ? CommissionRuleStatus.ACTIVE
        : ((rule.status as CommissionRuleStatus) ?? CommissionRuleStatus.ACTIVE),
      vendor_id: rule.vendor_id,
      category_id: rule.category_id,
      product_id: rule.product_id,
      currency_id: rule.currency_id ?? null,
      fixed_amount: rule.fixed_amount ?? '',
      minimum_amount: rule.minimum_amount ?? '',
      effective_from: replacement ? '' : commissionUtcInput(rule.effective_from),
      effective_until: replacement ? '' : commissionUtcInput(rule.effective_until),
      replaces_rule_id: replacement ? rule.id : null,
    });
    this.form.markAsPristine();
  }
}
