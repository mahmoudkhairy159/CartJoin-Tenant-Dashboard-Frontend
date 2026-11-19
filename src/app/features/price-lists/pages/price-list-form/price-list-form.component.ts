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
import { MatCheckboxModule } from '@angular/material/checkbox';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, Subscription, catchError, of, tap } from 'rxjs';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { PriceList, PriceListAudience, PriceListMutationResult, PriceListPayload } from '@domain/models/price-list.model';
import { ReferenceApiService } from '@features/reference/services/reference-api.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { DateFieldComponent } from '@shared/components/date-field/date-field.component';
import { EntitySelectComponent } from '@shared/components/entity-select/entity-select.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { PriceListVersion } from '../../models/price-list-versions.model';
import { PRICE_LIST_PERMISSIONS } from '../../price-lists.permissions';
import { PriceListVersionsApiService } from '../../services/price-list-versions-api.service';
import { PriceListsApiService } from '../../services/price-lists-api.service';

/**
 * A price list's own fields. **Its items are edited on the detail page**, not
 * here: `syncItems` is a separate endpoint behind a separate permission key, so
 * a role may be able to rename a list without being able to change what is in
 * it.
 *
 * The currency must be an **active** one — `StorePriceListRequest` checks
 * `exists:currencies,id` with `is_active = 1` — so the picker offers only those.
 */
@Component({
  selector: 'app-price-list-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    MatCheckboxModule,
    ActionButtonComponent,
    AlertComponent,
    DateFieldComponent,
    EntitySelectComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
  ],
  templateUrl: './price-list-form.component.html',
})
export class PriceListFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(PriceListsApiService);
  private readonly versionsApi = inject(PriceListVersionsApiService);
  private readonly reference = inject(ReferenceApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  readonly permissionsMap = PRICE_LIST_PERMISSIONS;

  readonly selected_currency_id = signal<DropdownOption | null>(null);
  readonly selected_user_group_id = signal<DropdownOption | null>(null);
  readonly status = signal<PageStatus>('ready');
  readonly loadError = signal('errors.generic');
  readonly listId = signal<number | null>(null);
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;
  readonly audience = PriceListAudience;
  readonly needsAudienceReview = signal(false);
  readonly currencyLocked = signal(false);
  readonly conflict = signal(false);
  readonly prioritySelectionEnabled = signal<boolean | null>(null);
  private revision: number | undefined;
  private loadRequest?: Subscription;

  readonly isCreateMode = computed(() => this.listId() === null);
  readonly titleKey = computed(() =>
    this.isCreateMode() ? 'priceLists.form.createTitle' : 'priceLists.form.editTitle',
  );

  readonly currencySource = (query: { search?: string; per_page: number }) =>
    this.reference.currencyOptions({ search: query.search, per_page: query.per_page }) as never;

  readonly groupSource = (query: { search?: string; per_page: number }) =>
    this.api.userGroupOptionsSource({ search: query.search, per_page: query.per_page }) as never;

  readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(255)]],
    currency_id: this.fb.control<number | null>(null, Validators.required),
    audience_type: this.fb.control<PriceListAudience | null>(null, Validators.required),
    user_group_id: this.fb.control<number | null>(null),
    priority: this.fb.control(0, [Validators.required, Validators.pattern(/^-?\d+$/), Validators.min(-2147483648), Validators.max(2147483647)]),
    is_active: this.fb.control(false),
    valid_from: this.fb.control<string>(''),
    valid_to: this.fb.control<string>(''),
  });

  constructor() {
    this.form.controls.audience_type.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((audience) => {
        const group = this.form.controls.user_group_id;
        group.setValidators(audience === PriceListAudience.CustomerGroup ? Validators.required : null);
        group.updateValueAndValidity();
      });

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.listId.set(id);
      if (id === null) {
        this.loadRequest?.unsubscribe();
        this.revision = undefined;
        this.prioritySelectionEnabled.set(null);
        this.conflict.set(false);
        this.needsAudienceReview.set(false);
        this.currencyLocked.set(false);
        this.form.controls.currency_id.enable();
        this.form.reset();
        this.status.set('ready');
        return;
      }
      this.load(id);
    });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  reload(): void {
    const id = this.listId();
    if (id !== null) {
      this.load(id);
    }
  }

  backToList(): void {
    void this.router.navigate(['/price-lists']);
  }

  submit(): void {
    if (this.conflict()) {
      return;
    }
    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    const raw = this.form.getRawValue();
    const id = this.listId();
    if (raw.audience_type === null || raw.currency_id === null) {
      this.submitState.finish();
      return;
    }

    if (id !== null && this.revision === undefined) {
      this.submitState.finish();
      this.conflict.set(true);
      return;
    }

    // `after_or_equal:valid_from` server-side; caught here so the message names
    // the field rather than arriving as a whole-form 422.
    if (raw.valid_from && raw.valid_to && raw.valid_to < raw.valid_from) {
      this.submitState.finish();
      this.toast.error('priceLists.form.errors.endBeforeStart');
      return;
    }

    const payload: PriceListPayload = {
      name: raw.name,
      ...(this.currencyLocked() ? {} : { currency_id: raw.currency_id }),
      audience_type: raw.audience_type,
      user_group_id: raw.audience_type === PriceListAudience.CustomerGroup ? raw.user_group_id : null,
      priority: raw.priority,
      is_active: raw.is_active,
      valid_from: raw.valid_from || null,
      valid_to: raw.valid_to || null,
      ...(id === null ? {} : { expected_revision: this.revision }),
    };

    const request: Observable<PriceListVersion | PriceListMutationResult | undefined> =
      id === null
        ? this.versionsApi.create(payload)
        : this.api.updatePriceList(id, payload, formWriteOptions());

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (saved) => {
        this.submitState.finish();
        this.form.markAsPristine();
        this.toast.success(id === null ? 'priceLists.form.created' : 'priceLists.form.updated');
        if (saved && 'price_list_id' in saved) {
          void this.router.navigate(['/price-lists', saved.price_list_id, 'versions']);
        } else {
          this.backToList();
        }
      },
      error: (error: ApiError) => {
        if (error.statusCode === 409) {
          this.submitState.finish();
          this.conflict.set(true);
          return;
        }
        if (error.statusCode === 404) {
          this.status.set('not-found');
          this.submitState.finish();
          return;
        }
        this.submitState.fail(error, { form: this.form, defaultMessage: 'errors.generic' });
      },
    });
  }

  private load(id: number): void {
    this.loadRequest?.unsubscribe();
    this.status.set('loading');

    this.loadRequest = this.api
      .showPriceList(id)
      .pipe(
        tap((list) => {
          if (id !== this.listId()) {
            return;
          }
          if (!list) {
            this.status.set('not-found');
            return;
          }
          if (list.versioned) {
            void this.router.navigate(['/price-lists', id, 'versions'], { replaceUrl: true });
            return;
          }
          this.patch(list);
          this.status.set('ready');
        }),
        catchError((error: ApiError) => {
          if (id !== this.listId()) {
            return of(undefined);
          }
          if (error.statusCode === 404) {
            this.status.set('not-found');
            return of(undefined);
          }
          this.loadError.set(error.message || 'errors.generic');
          this.status.set('error');
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  private patch(list: PriceList): void {
    this.revision = list.revision;
    this.prioritySelectionEnabled.set(list.priority_selection_enabled ?? null);
    this.conflict.set(false);
    this.submitState.setFormError(null);
    this.needsAudienceReview.set(list.audience_type == null);
    const currencyLocked = (list.items_count ?? list.items?.length ?? 0) > 0;
    this.currencyLocked.set(currencyLocked);
    if (currencyLocked) {
      this.form.controls.currency_id.disable();
    } else {
      this.form.controls.currency_id.enable();
    }
    this.selected_currency_id.set(
      list.currency_id != null && list.currency_code
        ? { id: list.currency_id, name: list.currency_code }
        : null,
    );
    this.selected_user_group_id.set(
      list.user_group_id != null && list.user_group_name
        ? { id: list.user_group_id, name: list.user_group_name }
        : null,
    );
    this.form.patchValue({
      name: list.name,
      currency_id: list.currency_id,
      audience_type: list.audience_type ?? null,
      user_group_id: list.user_group_id,
      priority: list.priority ?? 0,
      is_active: list.is_active,
      valid_from: datePart(list.valid_from),
      valid_to: datePart(list.valid_to),
    });
    this.form.markAsPristine();
  }
}

/** Trims a timestamp to the date part a `<input type="date">` accepts. */
function datePart(value: string | null): string {
  return value ? value.slice(0, 10) : '';
}
