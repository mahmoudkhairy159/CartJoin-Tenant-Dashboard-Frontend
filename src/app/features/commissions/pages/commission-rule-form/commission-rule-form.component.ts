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

  readonly isCreateMode = computed(() => this.recordId() === null);
  readonly titleKey = computed(() =>
    this.isCreateMode() ? 'commissions.rules.form.createTitle' : 'commissions.rules.form.editTitle',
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

  readonly form = this.fb.group({
    type: this.fb.control<CommissionRuleType>(CommissionRuleType.PERCENTAGE, Validators.required),
    value: ['', [Validators.required, Validators.pattern(COMMISSION_MONEY_PATTERN)]],
    priority: this.fb.control<number | null>(null, Validators.min(0)),
    status: this.fb.control<CommissionRuleStatus>(CommissionRuleStatus.ACTIVE),
    vendor_id: this.fb.control<number | null>(null),
    category_id: this.fb.control<number | null>(null),
    product_id: this.fb.control<number | null>(null),
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.recordId.set(numericRouteId(params.get('id')));
      this.reload();
    });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  backToList(): void {
    void this.router.navigate(['/commission-rules']);
  }

  /** Switching scope clears the other two ids, so only one can ever be sent. */
  selectScope(kind: CommissionRuleScopeKind): void {
    this.scopeKind.set(kind);
    this.form.patchValue({
      vendor_id: kind === 'vendor' ? this.form.controls.vendor_id.value : null,
      category_id: kind === 'category' ? this.form.controls.category_id.value : null,
      product_id: kind === 'product' ? this.form.controls.product_id.value : null,
    });
    this.form.markAsDirty();
  }

  reload(): void {
    const id = this.recordId();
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
    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    const raw = this.form.getRawValue();
    const kind = this.scopeKind();

    if (kind !== 'tenant' && this.scopeIdFor(kind) === null) {
      this.submitState.setFormError('commissions.rules.form.errors.scopeRequired');
      return;
    }

    // Exactly one scope column, or none — never two. The other two go out as
    // explicit nulls so an edit can also *clear* a scope.
    const payload = {
      type: raw.type,
      value: raw.value.trim(),
      priority: raw.priority,
      status: raw.status,
      vendor_id: kind === 'vendor' ? raw.vendor_id : null,
      category_id: kind === 'category' ? raw.category_id : null,
      product_id: kind === 'product' ? raw.product_id : null,
    };

    const id = this.recordId();
    const request =
      id === null
        ? this.api.createRule(payload, formWriteOptions())
        : this.api.updateRule(id, payload, formWriteOptions());

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.form.markAsPristine();
        this.toast.success(id === null ? 'commissions.rules.created' : 'commissions.rules.updated');
        this.backToList();
      },
      error: (error: ApiError) => {
        this.submitState.fail(error, {
          form: this.form,
          // `scope` is a synthetic field with no control; without this alias
          // its message would be dropped on the floor.
          validationAliases: { scope: 'vendor_id' },
          defaultMessage: 'errors.generic',
        });
      },
    });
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
    this.form.patchValue({
      type: (rule.type as CommissionRuleType) ?? CommissionRuleType.PERCENTAGE,
      value: rule.value,
      priority: rule.priority,
      status: (rule.status as CommissionRuleStatus) ?? CommissionRuleStatus.ACTIVE,
      vendor_id: rule.vendor_id,
      category_id: rule.category_id,
      product_id: rule.product_id,
    });
    this.form.markAsPristine();
  }
}
