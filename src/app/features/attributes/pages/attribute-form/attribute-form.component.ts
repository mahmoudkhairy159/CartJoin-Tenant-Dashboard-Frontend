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
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, of, tap } from 'rxjs';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { AttributeType, AttributeTypeValues } from '@domain/enums/attribute-type';
import { Attribute, AttributePayload } from '@domain/models/attribute.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { EntitySelectComponent } from '@shared/components/entity-select/entity-select.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import {
  TranslatableInputComponent,
  TranslatableInputField,
  TranslatableLocale,
} from '@shared/components/translatable-input/translatable-input.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { ATTRIBUTE_PERMISSIONS } from '@features/products/products.permissions';
import { AttributesApiService } from '../../services/attributes-api.service';

/**
 * Create or edit one attribute, with its values in the same form.
 *
 * The backend supports exactly this: `StoreAttributeRequest` accepts an inline
 * `values` array alongside the attribute's own fields, so a whole axis —
 * "Colour: Red, Green, Blue" — is one round trip rather than four.
 *
 * On **update** the values array is sent the same way, which replaces the set.
 * The warning above the editor says so, because losing a value silently breaks
 * every variant defined by it.
 */
@Component({
  selector: 'app-attribute-form',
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
    TranslatableInputComponent,
  ],
  templateUrl: './attribute-form.component.html',
  styleUrl: './attribute-form.component.scss',
})
export class AttributeFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(AttributesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  readonly managePermission = ATTRIBUTE_PERMISSIONS.manage;
  readonly attributeTypes = AttributeTypeValues;

  readonly selected_attribute_group_id = signal<DropdownOption | null>(null);
  readonly status = signal<PageStatus>('ready');
  readonly loadError = signal('errors.generic');
  readonly attributeId = signal<number | null>(null);
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  readonly isCreateMode = computed(() => this.attributeId() === null);
  readonly titleKey = computed(() =>
    this.isCreateMode() ? 'attributes.form.createTitle' : 'attributes.form.editTitle',
  );

  readonly typeLabels = translatedComputed<Readonly<Record<number, string>>>(() =>
    Object.fromEntries(
      AttributeTypeValues.map((value) => [value, this.i18n.instant(`attributes.types.${value}`)]),
    ),
  );

  readonly groupSource = (query: { search?: string; per_page: number }) =>
    this.api.listGroups({ search: query.search, per_page: query.per_page }) as never;

  readonly locales = translatedComputed<readonly TranslatableLocale[]>(() => [
    { code: 'en', label: this.i18n.instant('attributes.form.locales.en'), dir: 'ltr' },
    { code: 'ar', label: this.i18n.instant('attributes.form.locales.ar'), dir: 'rtl' },
  ]);

  readonly nameFields = translatedComputed<readonly TranslatableInputField[]>(() => [
    {
      controlName: 'name',
      label: this.i18n.instant('attributes.form.fields.name'),
      required: true,
    },
  ]);

  readonly form = this.fb.group({
    en: this.fb.group({ name: ['', [Validators.required, Validators.maxLength(255)]] }),
    ar: this.fb.group({ name: ['', [Validators.required, Validators.maxLength(255)]] }),
    type: this.fb.control<AttributeType>(AttributeTypeValues[0]!, Validators.required),
    attribute_group_id: this.fb.control<number | null>(null),
    is_filterable: this.fb.control(false),
    is_required: this.fb.control(false),
    sort_order: this.fb.control<number | null>(null),
    values: this.fb.array<ReturnType<AttributeFormComponent['valueGroup']>>([]),
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.attributeId.set(id);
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

  get values() {
    return this.form.controls.values;
  }

  valueGroup() {
    return this.fb.group({
      id: this.fb.control<number | null>(null),
      en: this.fb.group({
        label: ['', [Validators.required, Validators.maxLength(255)]],
        value: ['', [Validators.required, Validators.maxLength(255)]],
      }),
      ar: this.fb.group({
        label: ['', [Validators.required, Validators.maxLength(255)]],
        value: ['', [Validators.required, Validators.maxLength(255)]],
      }),
      color_hex: this.fb.control<string | null>(null, Validators.maxLength(7)),
      sort_order: this.fb.control<number | null>(null),
    });
  }

  addValue(): void {
    this.values.push(this.valueGroup());
    this.form.markAsDirty();
  }

  removeValue(index: number): void {
    this.values.removeAt(index);
    this.form.markAsDirty();
  }

  reload(): void {
    const id = this.attributeId();
    if (id !== null) {
      this.load(id);
    }
  }

  backToList(): void {
    void this.router.navigate(['/attributes']);
  }

  submit(): void {
    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    const raw = this.form.getRawValue();
    const payload: AttributePayload = {
      en: { name: raw.en.name },
      ar: { name: raw.ar.name },
      type: raw.type,
      attribute_group_id: raw.attribute_group_id,
      is_filterable: raw.is_filterable ? 1 : 0,
      is_required: raw.is_required ? 1 : 0,
      sort_order: raw.sort_order,
    };

    // Only send `values` when there are some: the rules make every locale field
    // required once the key is present, so an empty array would be pointless and
    // a partially typed row is a 422 the operator should see before submitting.
    if (raw.values.length > 0) {
      payload.values = raw.values.map((value) => ({
        en: { label: value.en.label, value: value.en.value },
        ar: { label: value.ar.label, value: value.ar.value },
        color_hex: value.color_hex || null,
        sort_order: value.sort_order,
      }));
    }

    const id = this.attributeId();
    const request =
      id === null
        ? this.api.createAttribute(payload, formWriteOptions())
        : this.api.updateAttribute(id, payload, formWriteOptions());

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.form.markAsPristine();
        this.toast.success(id === null ? 'attributes.form.created' : 'attributes.form.updated');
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
      .showAttribute(id)
      .pipe(
        tap((attribute) => {
          if (!attribute) {
            this.status.set('not-found');
            return;
          }
          this.patch(attribute);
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

  private patch(attribute: Attribute): void {
    this.selected_attribute_group_id.set(
      attribute.attribute_group?.id != null && attribute.attribute_group?.name
        ? { id: attribute.attribute_group?.id!, name: attribute.attribute_group?.name! }
        : null,
    );
    this.values.clear();

    for (const value of attribute.values ?? []) {
      const group = this.valueGroup();
      group.patchValue({
        id: value.id,
        en: {
          label: value.translations?.['en']?.label ?? value.label ?? '',
          value: value.translations?.['en']?.value ?? value.value ?? '',
        },
        ar: {
          label: value.translations?.['ar']?.label ?? value.label ?? '',
          value: value.translations?.['ar']?.value ?? value.value ?? '',
        },
        color_hex: value.color_hex,
        sort_order: value.sort_order,
      });
      this.values.push(group);
    }

    this.form.patchValue({
      en: { name: attribute.translations?.['en']?.name ?? attribute.name ?? '' },
      ar: { name: attribute.translations?.['ar']?.name ?? attribute.name ?? '' },
      type: attribute.type,
      attribute_group_id: attribute.attribute_group_id,
      is_filterable: attribute.is_filterable,
      is_required: attribute.is_required,
      sort_order: attribute.sort_order,
    });
    this.form.markAsPristine();
  }
}
