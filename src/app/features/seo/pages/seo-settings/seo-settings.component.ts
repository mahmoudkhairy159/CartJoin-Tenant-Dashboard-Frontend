import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import {
  SEO_ROBOTS_MAX_LENGTH,
  SEO_SITEMAP_FREQUENCIES,
  SEO_TRACKING_ID_MAX_LENGTH,
  SeoRobotsValidation,
  SeoSettings,
  SeoSitemapFrequency,
} from '@domain/models/seo.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PageStatus } from '@shared/utils/page-status';
import { SeoApiService } from '../../services/seo-api.service';
import { SEO_PERMISSIONS } from '../../seo.permissions';
import { SeoSitemapComponent } from './seo-sitemap.component';

/**
 * The writable fields, named exactly as `UpdateSeoSettingsRequest` validates
 * them — so a 422 keyed by one of these reaches the control it belongs to.
 */
type SeoSettingsField =
  | 'seo_google_analytics_id'
  | 'seo_google_tag_manager_id'
  | 'seo_facebook_pixel_id'
  | 'seo_robots_custom'
  | 'seo_noindex_out_of_stock'
  | 'seo_sitemap_change_frequency';

const LEGACY_INACTIVE_FIELDS: readonly SeoSettingsField[] = [
  'seo_google_analytics_id',
  'seo_google_tag_manager_id',
  'seo_facebook_pixel_id',
  'seo_sitemap_change_frequency',
];

@Component({
  selector: 'app-seo-settings',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCheckboxModule,
    MatSelectModule,
    ActionButtonComponent,
    AlertComponent,
    EntityCardComponent,
    ErrorStateComponent,
    HasPermissionDirective,
    LoadingBlockComponent,
    SeoSitemapComponent,
  ],
  templateUrl: './seo-settings.component.html',
  styleUrl: './seo-settings.component.scss',
})
export class SeoSettingsComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(SeoApiService);
  private readonly i18n = inject(I18nService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly permission = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly submitState = createAsyncFormSubmit();

  readonly permissions = SEO_PERMISSIONS;
  readonly canManageSettings = computed(() =>
    this.permission.hasAny(this.session.tenantAdmin()?.role ?? null, SEO_PERMISSIONS.settings),
  );
  readonly frequencies = SEO_SITEMAP_FREQUENCIES;
  readonly trackingIdMaxLength = SEO_TRACKING_ID_MAX_LENGTH;
  readonly robotsMaxLength = SEO_ROBOTS_MAX_LENGTH;

  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly validatingRobots = signal(false);
  readonly robotsValidation = signal<SeoRobotsValidation | null>(null);
  readonly robotsValidationError = signal<string | null>(null);
  private readonly inactiveFields = signal<readonly string[]>(LEGACY_INACTIVE_FIELDS);
  readonly inactive = (field: SeoSettingsField): boolean => this.inactiveFields().includes(field);

  readonly frequencyLabels = translatedComputed<Record<string, string>>(() =>
    Object.fromEntries(
      SEO_SITEMAP_FREQUENCIES.map((value) => [
        value,
        this.i18n.instant(`seo.settings.frequencies.${value}`),
      ]),
    ),
  );

  readonly form = this.fb.group({
    seo_google_analytics_id: ['', Validators.maxLength(SEO_TRACKING_ID_MAX_LENGTH)],
    seo_google_tag_manager_id: ['', Validators.maxLength(SEO_TRACKING_ID_MAX_LENGTH)],
    seo_facebook_pixel_id: ['', Validators.maxLength(SEO_TRACKING_ID_MAX_LENGTH)],
    seo_robots_custom: ['', Validators.maxLength(SEO_ROBOTS_MAX_LENGTH)],
    seo_noindex_out_of_stock: this.fb.control(false),
    seo_sitemap_change_frequency: this.fb.control<SeoSitemapFrequency>('weekly'),
  });

  constructor() {
    if (this.canManageSettings()) this.reload();
    this.form.controls.seo_robots_custom.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.robotsValidation.set(null);
      this.robotsValidationError.set(null);
    });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  reload(): void {
    this.status.set('loading');
    this.api
      .showSettings()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (settings) => {
          this.patch(settings);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          this.loadError.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }

  submit(): void {
    if (!this.submitState.begin(this.form)) {
      return;
    }

    const raw = this.form.getRawValue();

    this.api
      .updateSettings(
        {
          seo_google_analytics_id: raw.seo_google_analytics_id.trim(),
          seo_google_tag_manager_id: raw.seo_google_tag_manager_id.trim(),
          seo_facebook_pixel_id: raw.seo_facebook_pixel_id.trim(),
          seo_robots_custom: raw.seo_robots_custom.trim() || null,
          seo_noindex_out_of_stock: raw.seo_noindex_out_of_stock,
          seo_sitemap_change_frequency: raw.seo_sitemap_change_frequency,
        },
        formWriteOptions(),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (settings) => {
          this.submitState.finish();
          this.toast.success('seo.settings.saved');
          this.patch(settings);
        },
        error: (error: ApiError) => {
          this.submitState.fail(error, { form: this.form, defaultMessage: 'errors.generic' });
        },
      });
  }

  /**
   * The message for one control — a local rule, or the 422 line
   * `submitState.fail` wrote onto it. Every key here is a real
   * `UpdateSeoSettingsRequest` field, so a returned error always lands.
   */
  controlError(path: SeoSettingsField): string | null {
    const control = this.form.get(path);
    return control ? fieldError(control) : null;
  }

  validateRobots(): void {
    const control = this.form.controls.seo_robots_custom;
    if (control.invalid || this.validatingRobots()) return;

    const value = control.value.trim();
    this.validatingRobots.set(true);
    this.robotsValidation.set(null);
    this.robotsValidationError.set(null);
    this.api.validateRobots(value || null, formWriteOptions()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        this.validatingRobots.set(false);
        if (control.value.trim() === value) this.robotsValidation.set(result ?? null);
      },
      error: (error: ApiError) => {
        this.validatingRobots.set(false);
        if (control.value.trim() === value) this.robotsValidationError.set(error.message || 'errors.generic');
      },
    });
  }

  resetRobots(): void {
    const control = this.form.controls.seo_robots_custom;
    control.setValue('');
    control.markAsDirty();
  }

  private patch(settings: SeoSettings | undefined): void {
    this.inactiveFields.set(settings?.inactive_fields ?? LEGACY_INACTIVE_FIELDS);
    this.form.reset({
      seo_google_analytics_id: settings?.seo_google_analytics_id ?? '',
      seo_google_tag_manager_id: settings?.seo_google_tag_manager_id ?? '',
      seo_facebook_pixel_id: settings?.seo_facebook_pixel_id ?? '',
      seo_robots_custom: settings?.seo_robots_custom ?? '',
      seo_noindex_out_of_stock: Boolean(settings?.seo_noindex_out_of_stock),
      // The resource defaults this to `weekly` rather than returning null.
      seo_sitemap_change_frequency:
        (settings?.seo_sitemap_change_frequency as SeoSitemapFrequency) ?? 'weekly',
    });
    this.form.markAsPristine();
  }
}
