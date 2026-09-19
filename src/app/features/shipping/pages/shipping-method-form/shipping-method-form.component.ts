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
import { Observable, catchError, of, tap } from 'rxjs';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { ShippingMethodType, ShippingMethodTypeValues } from '@domain/enums/shipping-method-type';
import { ShippingMethod, ShippingMethodPayload } from '@domain/models/shipping.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { ShippingApiService } from '../../services/shipping-api.service';
import { SHIPPING_METHOD_PERMISSIONS } from '../../shipping.permissions';
import { methodTypeLabels } from '../shipping-views';

/**
 * Create or edit a shipping method.
 *
 * **The zone is chosen once and never again.** Creation posts to
 * `shipping/zones/{zone}/methods`, and there is no route that moves a method
 * between zones — so on edit the picker is replaced by the zone's name, and
 * `shipping_zone_id` never appears in a payload either way.
 *
 * When the form is opened from a zone's Methods tab, `?shippingZoneId=` carries
 * the zone through and the picker starts on it.
 */
@Component({
  selector: 'app-shipping-method-form',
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
    EntityLinkComponent,
    EntitySelectComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
  ],
  templateUrl: './shipping-method-form.component.html',
})
export class ShippingMethodFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(ShippingApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  readonly permissionsMap = SHIPPING_METHOD_PERMISSIONS;
  readonly types = ShippingMethodTypeValues;

  readonly status = signal<PageStatus>('ready');
  readonly loadError = signal('errors.generic');
  readonly methodId = signal<number | null>(null);
  /** Shown instead of the picker once the method exists. */
  readonly lockedZoneName = signal<string | null>(null);
  /** The same zone as a destination, so the locked name stays navigable. */
  readonly lockedZoneId = signal<number | null>(null);
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  readonly isCreateMode = computed(() => this.methodId() === null);
  readonly titleKey = computed(() =>
    this.isCreateMode() ? 'shippingMethods.form.createTitle' : 'shippingMethods.form.editTitle',
  );

  readonly typeLabels = translatedComputed(() => methodTypeLabels(this.i18n));

  readonly zoneSource: EntitySelectSource = (query) =>
    this.api.zoneOptions({ search: query.search });

  readonly form = this.fb.group({
    // Create-only, and never part of a payload: it is the POST path.
    shipping_zone_id: this.fb.control<number | null>(null, Validators.required),
    name: ['', [Validators.required, Validators.maxLength(255)]],
    description: this.fb.control<string | null>(null),
    type: this.fb.control<ShippingMethodType>(ShippingMethodType.FLAT_RATE, Validators.required),
    is_active: this.fb.control(true),
    sort_order: this.fb.control<number | null>(null),
    estimated_days: this.fb.control<number | null>(null),
    carrier: this.fb.control<string | null>(null),
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.methodId.set(id);
      if (id === null) {
        this.applyZoneFromQuery();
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
    const id = this.methodId();
    if (id !== null) {
      this.load(id);
    }
  }

  backToList(): void {
    void this.router.navigate(['/shipping-methods']);
  }

  submit(): void {
    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    const raw = this.form.getRawValue();
    const id = this.methodId();

    // No `shipping_zone_id`: on create it is the path, and on update there is
    // no route that would accept it.
    const payload: ShippingMethodPayload = {
      name: raw.name,
      description: raw.description?.trim() ? raw.description : null,
      type: raw.type,
      is_active: raw.is_active,
      carrier: raw.carrier?.trim() ? raw.carrier : null,
      estimated_days: raw.estimated_days,
      ...(raw.sort_order === null ? {} : { sort_order: raw.sort_order }),
    };

    const request: Observable<unknown> =
      id === null
        ? this.api.createMethod(raw.shipping_zone_id as number, payload, formWriteOptions())
        : this.api.updateMethod(id, payload, formWriteOptions());

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.form.markAsPristine();
        this.toast.success(
          id === null ? 'shippingMethods.form.created' : 'shippingMethods.form.updated',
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

  /** `?shippingZoneId=` from a zone's Methods tab, when the form was opened there. */
  private applyZoneFromQuery(): void {
    const raw = this.route.snapshot.queryParamMap.get('shippingZoneId');
    const zoneId = raw === null ? null : Number(raw);
    if (zoneId !== null && Number.isSafeInteger(zoneId) && zoneId > 0) {
      this.form.controls.shipping_zone_id.setValue(zoneId);
    }
  }

  private load(id: number): void {
    this.status.set('loading');

    this.api
      .showMethod(id)
      .pipe(
        tap((method) => {
          if (!method) {
            this.status.set('not-found');
            return;
          }
          this.patch(method);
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

  private patch(method: ShippingMethod): void {
    this.form.patchValue({
      shipping_zone_id: method.shipping_zone_id,
      name: method.name,
      description: method.description,
      type: method.type ?? ShippingMethodType.FLAT_RATE,
      is_active: method.is_active,
      sort_order: method.sort_order,
      estimated_days: method.estimated_days,
      carrier: method.carrier,
    });
    // Immutable after creation: the control is disabled rather than hidden, so
    // the operator can still see which zone this method belongs to.
    this.form.controls.shipping_zone_id.disable({ emitEvent: false });
    this.lockedZoneName.set(method.shipping_zone?.name ?? `#${method.shipping_zone_id}`);
    this.lockedZoneId.set(method.shipping_zone_id ?? null);
    this.form.markAsPristine();
  }
}
