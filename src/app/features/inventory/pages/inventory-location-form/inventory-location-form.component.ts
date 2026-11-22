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
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, of, tap } from 'rxjs';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import {
  InventoryLocationType,
  InventoryLocationTypeValues,
} from '@domain/enums/inventory-location-type';
import { InventoryLocation, InventoryLocationPayload } from '@domain/models/inventory.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { EntitySelectComponent } from '@shared/components/entity-select/entity-select.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { TenantBranchesApiService } from '@features/tenant-branches/services/tenant-branches-api.service';
import { INVENTORY_PERMISSIONS } from '../../inventory.permissions';
import { InventoryApiService } from '../../services/inventory-api.service';
import { LocationLookupService } from '../../services/location-lookup.service';

/**
 * Create or edit one stock location.
 *
 * ⚠️ **The name goes out as `name: { en, ar }`**, not the `en: { name }` shape
 * every other translatable form on this surface uses.
 * `StoreInventoryLocationRequest` validates `name.en` and `name.ar`, so the
 * usual shape is a 422. This is the only form in the application that does it
 * this way.
 *
 * `code` is unique **per store**, so another store using the same code is not a
 * conflict and the server-side check ignores the row being edited.
 */
@Component({
  selector: 'app-inventory-location-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    MatCheckboxModule,
    MatSelectModule,
    ActionButtonComponent,
    AlertComponent,
    EntitySelectComponent,
    ErrorStateComponent,
    NotFoundStateComponent,
    LoadingBlockComponent,
  ],
  templateUrl: './inventory-location-form.component.html',
})
export class InventoryLocationFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(InventoryApiService);
  private readonly branches = inject(TenantBranchesApiService);
  private readonly lookup = inject(LocationLookupService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  readonly permissionsMap = INVENTORY_PERMISSIONS.locations;
  readonly locationTypes = InventoryLocationTypeValues;

  readonly status = signal<PageStatus>('ready');
  readonly loadError = signal('errors.generic');
  readonly locationId = signal<number | null>(null);
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  readonly isCreateMode = computed(() => this.locationId() === null);
  readonly titleKey = computed(() =>
    this.isCreateMode()
      ? 'inventory.locations.form.createTitle'
      : 'inventory.locations.form.editTitle',
  );

  readonly typeLabels = translatedComputed<Readonly<Record<number, string>>>(() =>
    Object.fromEntries(
      InventoryLocationTypeValues.map((value) => [
        value,
        this.i18n.instant(`inventory.locationTypes.${value}`),
      ]),
    ),
  );

  /**
   * A location may only point at one of this store's own branches; the backend
   * validates that and rejects a foreign id.
   */
  readonly branchSource = (query: { search?: string; per_page: number }) =>
    this.branches.optionsSource({ search: query.search, per_page: query.per_page }) as never;

  readonly form = this.fb.group({
    code: ['', [Validators.required, Validators.maxLength(50)]],
    name_en: ['', [Validators.required, Validators.maxLength(255)]],
    name_ar: this.fb.control<string>('', Validators.maxLength(255)),
    type: this.fb.control<InventoryLocationType>(
      InventoryLocationTypeValues[0]!,
      Validators.required,
    ),
    tenant_branch_id: this.fb.control<number | null>(null),
    is_active: this.fb.control(true),
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.locationId.set(id);
      if (id === null) {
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
    const id = this.locationId();
    if (id !== null) {
      this.load(id);
    }
  }

  backToList(): void {
    void this.router.navigate(['/inventory/locations']);
  }

  submit(): void {
    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    const raw = this.form.getRawValue();
    const payload: InventoryLocationPayload = {
      code: raw.code,
      // Locale keys nested under the field — the inverse of every other form.
      name: { en: raw.name_en, ar: raw.name_ar || null },
      type: raw.type,
      tenant_branch_id: raw.tenant_branch_id,
      is_active: raw.is_active ? 1 : 0,
    };

    const id = this.locationId();
    const request =
      id === null
        ? this.api.createLocation(payload, formWriteOptions())
        : this.api.updateLocation(id, payload, formWriteOptions());

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.form.markAsPristine();
        // Three other screens label rows from this list.
        this.lookup.invalidate();
        this.toast.success(
          id === null ? 'inventory.locations.form.created' : 'inventory.locations.form.updated',
        );
        this.backToList();
      },
      error: (error: ApiError) => {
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
    this.status.set('loading');

    this.api
      .showLocation(id)
      .pipe(
        tap((location) => {
          if (!location) {
            this.status.set('not-found');
            return;
          }
          this.patch(location);
          this.status.set('ready');
        }),
        catchError((error: ApiError) => {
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

  private patch(location: InventoryLocation): void {
    this.form.patchValue({
      code: location.code,
      name_en: location.translations?.['en']?.name ?? location.name ?? '',
      name_ar: location.translations?.['ar']?.name ?? '',
      type: location.type.value,
      tenant_branch_id: location.tenant_branch_id,
      is_active: location.is_active,
    });
    this.form.markAsPristine();
  }
}
