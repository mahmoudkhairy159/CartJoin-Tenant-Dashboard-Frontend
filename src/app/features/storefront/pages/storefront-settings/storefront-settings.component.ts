import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDialog } from '@angular/material/dialog';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { refreshSettingsOnFocus } from '@core/api/settings-revision';
import { SettingsHistoryComponent } from '@shared/components/settings-history/settings-history.component';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import {
  ANNOUNCEMENT_PAGES,
  AnnouncementPage,
  STOREFRONT_MESSAGE_MAX_LENGTH,
  STOREFRONT_TEXT_MAX_LENGTH,
  StorefrontSettings,
} from '@domain/models/storefront.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { DateTimeFieldComponent } from '@shared/components/date-time-field/date-time-field.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { ImageUploadComponent } from '@shared/components/image-upload/image-upload.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { toBackendDateTime, toDateTimeInputValue } from '@shared/forms/date-time-input';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { fieldError, setControlApiError } from '@shared/forms/form-errors';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PageStatus } from '@shared/utils/page-status';
import { MeasurementPolicyComponent } from '../../measurement-policy/measurement-policy.component';
import { StorefrontApiService } from '../../services/storefront-api.service';
import { StorefrontDomainsDialogComponent } from './storefront-domains-dialog.component';

/**
 * The writable fields, named exactly as `UpdateStorefrontSettingsRequest`
 * validates them — so a 422 keyed by one of these reaches its own control.
 */
type StorefrontSettingsField =
  | 'guest_checkout_enabled'
  | 'announcement_bar_enabled'
  | 'announcement_bar_text'
  | 'announcement_bar_url'
  | 'announcement_bar_pages'
  | 'announcement_bar_expires_at'
  | 'maintenance_mode'
  | 'maintenance_message'
  | 'cookie_consent_enabled'
  | 'footer_copyright_text'
  | 'logo'
  | 'favicon'
  | 'social_links';

const BRANDING_FIELDS = ['logo', 'favicon'] as const;
type BrandingField = (typeof BRANDING_FIELDS)[number];
const BRANDING_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];
const BRANDING_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
type SocialLinkForm = FormGroup<{ platform: FormControl<string>; url: FormControl<string> }>;
const SOCIAL_LINK_URL_MAX_LENGTH = 2048;

/**
 * The store's public-surface settings: the announcement bar, maintenance mode,
 * the cookie notice, the footer, branding and social links.
 *
 * ⚠️ **Maintenance mode takes the storefront offline for shoppers.** It is the
 * one switch here with an immediate, visible consequence, so it sits in its own
 * panel with its message beside it rather than in a list of checkboxes.
 *
 * Social links are editable rows that retain the API's platform-to-URL map.
 */
@Component({
  selector: 'app-storefront-settings',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ImageUploadComponent,
    MeasurementPolicyComponent,
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatCheckboxModule,
    ActionButtonComponent,
    AlertComponent,
    DateTimeFieldComponent,
    EntityCardComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    SettingsHistoryComponent,
  ],
  templateUrl: './storefront-settings.component.html',
  styleUrl: './storefront-settings.component.scss',
})
export class StorefrontSettingsComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(StorefrontApiService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host: ElementRef<HTMLElement> = inject(ElementRef);
  private readonly injector = inject(Injector);
  private readonly submitState = createAsyncFormSubmit();
  private readonly dialog = inject(MatDialog);

  openDomains(): void {
    this.dialog.open(StorefrontDomainsDialogComponent, { panelClass: 'app-dialog-panel' });
  }

  readonly textMaxLength = STOREFRONT_TEXT_MAX_LENGTH;
  readonly messageMaxLength = STOREFRONT_MESSAGE_MAX_LENGTH;
  readonly socialLinkUrlMaxLength = SOCIAL_LINK_URL_MAX_LENGTH;
  readonly fieldError = fieldError;
  readonly brandingFields = BRANDING_FIELDS;
  readonly brandingAccept = BRANDING_IMAGE_TYPES.join(',');
  readonly announcementPages = ANNOUNCEMENT_PAGES;

  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly settings = signal<StorefrontSettings | null>(null);
  readonly settingsRevision = signal<string | null>(null);
  readonly revisionConflict = signal(false);
  readonly uploadingBranding = signal<BrandingField | null>(null);
  readonly brandingUploadErrors = signal<Partial<Record<BrandingField, string>>>({});

  readonly form = this.fb.group({
    guest_checkout_enabled: this.fb.control(true),
    announcement_bar_enabled: this.fb.control(false),
    announcement_bar_text: ['', Validators.maxLength(STOREFRONT_TEXT_MAX_LENGTH)],
    announcement_bar_url: [
      '',
      [Validators.maxLength(STOREFRONT_TEXT_MAX_LENGTH), announcementLinkValidator],
    ],
    announcement_bar_pages: this.fb.control<AnnouncementPage[]>([]),
    announcement_bar_expires_at: this.fb.control(''),
    maintenance_mode: this.fb.control(false),
    maintenance_message: ['', Validators.maxLength(STOREFRONT_MESSAGE_MAX_LENGTH)],
    cookie_consent_enabled: this.fb.control(false),
    footer_copyright_text: ['', Validators.maxLength(STOREFRONT_TEXT_MAX_LENGTH)],
    logo: ['', [Validators.maxLength(STOREFRONT_TEXT_MAX_LENGTH), brandingUrlValidator]],
    favicon: ['', [Validators.maxLength(STOREFRONT_TEXT_MAX_LENGTH), brandingUrlValidator]],
    social_links: this.fb.array<SocialLinkForm>([]),
  });
  readonly socialLinks = this.form.controls.social_links;

  constructor() {
    this.reload();
    refreshSettingsOnFocus(
      () =>
        this.status() === 'ready' &&
        !this.hasUnsavedChanges() &&
        !this.busy() &&
        !this.revisionConflict(),
      () => this.reload(),
    );
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty || this.uploadingBranding() !== null;
  }

  addSocialLink(): void {
    const index = this.socialLinks.length;
    this.socialLinks.push(this.createSocialLink());
    this.form.markAsDirty();
    afterNextRender(
      () =>
        this.host.nativeElement.querySelector<HTMLElement>(`#social-platform-${index}`)?.focus(),
      { injector: this.injector },
    );
  }

  removeSocialLink(index: number): void {
    this.socialLinks.removeAt(index);
    this.form.markAsDirty();
  }

  toggleAnnouncementPage(page: AnnouncementPage, selected: boolean): void {
    const control = this.form.controls.announcement_bar_pages;
    control.setValue(
      selected ? [...control.value, page] : control.value.filter((item) => item !== page),
    );
    control.markAsDirty();
  }

  brandingPreview(field: BrandingField): string | null {
    const control = this.form.controls[field];
    return control.dirty ? blankToNull(control.value) : (this.settings()?.[`${field}_url`] ?? null);
  }

  uploadBranding(field: BrandingField, files: readonly File[]): void {
    const file = files[0];
    if (!file || this.busy() || this.uploadingBranding() || this.revisionConflict()) return;

    if (!BRANDING_IMAGE_TYPES.includes(file.type) || file.size > BRANDING_IMAGE_MAX_BYTES) {
      this.setBrandingUploadError(field, 'storefront.design.uploadInvalid');
      return;
    }

    this.setBrandingUploadError(field, null);
    this.uploadingBranding.set(field);
    this.api
      .uploadDesignAsset(`${field}_url`, file)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          const url = result?.url;
          if (!url || url.length > this.textMaxLength || brandingUrlValidator({ value: url })) {
            this.setBrandingUploadError(field, 'storefront.design.uploadFailed');
          } else {
            const control = this.form.controls[field];
            control.setValue(url);
            control.markAsDirty();
          }
          this.uploadingBranding.set(null);
        },
        error: (error: ApiError) => {
          this.setBrandingUploadError(
            field,
            error.errors?.['file']?.[0] || error.message || 'storefront.design.uploadFailed',
          );
          this.uploadingBranding.set(null);
        },
      });
  }

  clearBranding(field: BrandingField): void {
    if (this.busy() || this.uploadingBranding() || this.revisionConflict()) return;
    const control = this.form.controls[field];
    control.setValue('');
    control.markAsDirty();
    this.setBrandingUploadError(field, null);
  }

  private setBrandingUploadError(field: BrandingField, message: string | null): void {
    this.brandingUploadErrors.update((errors) => {
      const next = { ...errors };
      if (message) next[field] = message;
      else delete next[field];
      return next;
    });
  }

  reload(): void {
    this.status.set('loading');
    this.submitState.setFormError(null);
    this.api
      .showSettings((revision) => this.settingsRevision.set(revision))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (settings) => {
          this.settings.set(settings ?? null);
          this.patch(settings);
          this.revisionConflict.set(false);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          this.loadError.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }

  submit(): void {
    if (this.revisionConflict() || this.uploadingBranding()) return;
    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    const raw = this.form.getRawValue();
    if (raw.announcement_bar_enabled && !raw.announcement_bar_text.trim()) {
      this.submitState.finish();
      setControlApiError(this.form.controls.announcement_bar_text, 'validation.required');
      this.submitState.setFormError('validation.summary');
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }
    const links = new Map<string, string>();
    const validationAliases: Record<string, string> = {};
    for (const [index, row] of raw.social_links.entries()) {
      const platform = row.platform.trim();
      if (links.has(platform)) {
        this.submitState.finish();
        setControlApiError(
          this.socialLinks.at(index).controls.platform,
          'storefront.settings.socialLinks.duplicate',
        );
        this.submitState.setFormError('validation.summary');
        focusFirstInvalidControl(this.form, this.host.nativeElement);
        return;
      }
      links.set(platform, row.url.trim());
      validationAliases[`social_links.${platform}`] = `social_links.${index}.url`;
    }

    this.api
      .updateSettings(
        {
          ...(this.form.controls.guest_checkout_enabled.dirty
            ? { guest_checkout_enabled: raw.guest_checkout_enabled }
            : {}),
          announcement_bar_enabled: raw.announcement_bar_enabled,
          announcement_bar_text: blankToNull(raw.announcement_bar_text),
          announcement_bar_url: blankToNull(raw.announcement_bar_url),
          ...(this.form.controls.announcement_bar_pages.dirty
            ? { announcement_bar_pages: raw.announcement_bar_pages }
            : {}),
          ...(this.form.controls.announcement_bar_expires_at.dirty
            ? { announcement_bar_expires_at: toBackendDateTime(raw.announcement_bar_expires_at) }
            : {}),
          ...(this.form.controls.maintenance_mode.dirty
            ? { maintenance_mode: raw.maintenance_mode }
            : {}),
          maintenance_message: blankToNull(raw.maintenance_message),
          cookie_consent_enabled: raw.cookie_consent_enabled,
          footer_copyright_text: blankToNull(raw.footer_copyright_text),
          ...(this.form.controls.logo.dirty ? { logo: blankToNull(raw.logo) } : {}),
          ...(this.form.controls.favicon.dirty ? { favicon: blankToNull(raw.favicon) } : {}),
          social_links: links.size > 0 ? Object.fromEntries(links) : null,
        },
        {
          ...formWriteOptions(),
          revision: this.settingsRevision(),
          onRevision: (revision) => this.settingsRevision.set(revision),
        },
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (settings) => {
          this.submitState.finish();
          this.toast.success('storefront.settings.saved');
          this.settings.set(settings ?? null);
          this.patch(settings);
        },
        error: (error: ApiError) => {
          if (error.statusCode === 409) {
            this.revisionConflict.set(true);
            this.submitState.finish();
            this.submitState.setFormError('settingsRevision.conflict');
            return;
          }
          this.submitState.fail(error, { form: this.form, validationAliases });
          afterNextRender(() => focusFirstInvalidControl(this.form, this.host.nativeElement), {
            injector: this.injector,
          });
        },
      });
  }

  /**
   * The message for one control — a local rule, or the 422 line
   * `submitState.fail` wrote onto it.
   */
  controlError(path: StorefrontSettingsField): string | null {
    const control = this.form.get(path);
    return control
      ? fieldError(control, {
          pattern:
            path === 'announcement_bar_url'
              ? 'storefront.settings.validation.announcementLink'
              : 'storefront.settings.validation.brandingUrl',
        })
      : null;
  }

  private patch(settings: StorefrontSettings | undefined): void {
    this.brandingUploadErrors.set({});
    this.socialLinks.clear();
    this.form.reset({
      guest_checkout_enabled: settings?.guest_checkout_enabled ?? true,
      announcement_bar_enabled: settings?.announcement_bar_enabled ?? false,
      announcement_bar_text: settings?.announcement_bar_text ?? '',
      announcement_bar_url: settings?.announcement_bar_url ?? '',
      announcement_bar_pages: settings?.announcement_bar_pages ?? [],
      announcement_bar_expires_at: toDateTimeInputValue(
        settings?.announcement_bar_expires_at ?? null,
      ),
      maintenance_mode: settings?.maintenance_mode ?? false,
      maintenance_message: settings?.maintenance_message ?? '',
      cookie_consent_enabled: settings?.cookie_consent_enabled ?? false,
      footer_copyright_text: settings?.footer_copyright_text ?? '',
      logo: settings?.logo && isHttpUrl(settings.logo) ? settings.logo : '',
      favicon: settings?.favicon && isHttpUrl(settings.favicon) ? settings.favicon : '',
    });
    for (const [platform, url] of Object.entries(settings?.social_links ?? {})) {
      this.socialLinks.push(this.createSocialLink(platform, typeof url === 'string' ? url : ''));
    }
    this.form.markAsPristine();
  }

  private createSocialLink(platform = '', url = ''): SocialLinkForm {
    return this.fb.group({
      platform: [platform, [Validators.required, Validators.pattern(/\S/)]],
      url: [url, [httpUrlValidator, Validators.maxLength(SOCIAL_LINK_URL_MAX_LENGTH)]],
    });
  }
}

function blankToNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function httpUrlValidator(control: {
  value: string;
}): { required: true } | { pattern: true } | null {
  const url = control.value.trim();
  if (!url) {
    return { required: true };
  }

  return isHttpUrl(url) ? null : { pattern: true };
}

function brandingUrlValidator(control: { value: string }): { pattern: true } | null {
  const url = control.value.trim();
  return !url || (/^https:\/\//i.test(url) && URL.canParse(url)) ? null : { pattern: true };
}

function announcementLinkValidator(control: { value: string }): { pattern: true } | null {
  const url = control.value.trim();
  const storefrontPath = url.startsWith('/') && !url.startsWith('//') && !/[\s\\]/.test(url);
  return !url || storefrontPath || isHttpUrl(url) ? null : { pattern: true };
}

function isHttpUrl(url: string): boolean {
  return /^https?:\/\//i.test(url) && URL.canParse(url);
}
