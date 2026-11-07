import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { TranslatePipe } from '@ngx-translate/core';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import {
  STOREFRONT_MESSAGE_MAX_LENGTH,
  STOREFRONT_TEXT_MAX_LENGTH,
  StorefrontSettings,
} from '@domain/models/storefront.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError, setControlApiError } from '@shared/forms/form-errors';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PageStatus } from '@shared/utils/page-status';
import { StorefrontApiService } from '../../services/storefront-api.service';

/**
 * The writable fields, named exactly as `UpdateStorefrontSettingsRequest`
 * validates them — so a 422 keyed by one of these reaches its own control.
 */
type StorefrontSettingsField =
  | 'announcement_bar_enabled'
  | 'announcement_bar_text'
  | 'announcement_bar_url'
  | 'maintenance_mode'
  | 'maintenance_message'
  | 'cookie_consent_enabled'
  | 'footer_copyright_text'
  | 'logo'
  | 'favicon'
  | 'og_default_image'
  | 'custom_css'
  | 'social_links';

/**
 * The store's public-surface settings: the announcement bar, maintenance mode,
 * the cookie notice, the footer, branding paths, social links and custom CSS.
 *
 * ⚠️ **Maintenance mode takes the storefront offline for shoppers.** It is the
 * one switch here with an immediate, visible consequence, so it sits in its own
 * panel with its message beside it rather than in a list of checkboxes.
 *
 * ⚠️ **Branding round-trips asymmetrically**: the API answers resolved URLs
 * (`logo_url`) and accepts storage paths (`logo`). There is no upload route on
 * this guard, so the page shows the resolved URL read-only and edits the path.
 *
 * `social_links` is a free JSON object with no declared shape, so it is edited
 * as a simple key/value list rather than a fixed set of platforms this client
 * would be inventing.
 */
@Component({
  selector: 'app-storefront-settings',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCheckboxModule,
    ActionButtonComponent,
    AlertComponent,
    EntityCardComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
  ],
  templateUrl: './storefront-settings.component.html',
  styleUrl: './storefront-settings.component.scss',
})
export class StorefrontSettingsComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(StorefrontApiService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly submitState = createAsyncFormSubmit();

  readonly textMaxLength = STOREFRONT_TEXT_MAX_LENGTH;
  readonly messageMaxLength = STOREFRONT_MESSAGE_MAX_LENGTH;

  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly settings = signal<StorefrontSettings | null>(null);

  readonly form = this.fb.group({
    announcement_bar_enabled: this.fb.control(false),
    announcement_bar_text: ['', Validators.maxLength(STOREFRONT_TEXT_MAX_LENGTH)],
    announcement_bar_url: ['', Validators.maxLength(STOREFRONT_TEXT_MAX_LENGTH)],
    maintenance_mode: this.fb.control(false),
    maintenance_message: ['', Validators.maxLength(STOREFRONT_MESSAGE_MAX_LENGTH)],
    cookie_consent_enabled: this.fb.control(false),
    footer_copyright_text: ['', Validators.maxLength(STOREFRONT_TEXT_MAX_LENGTH)],
    logo: ['', Validators.maxLength(STOREFRONT_TEXT_MAX_LENGTH)],
    favicon: ['', Validators.maxLength(STOREFRONT_TEXT_MAX_LENGTH)],
    og_default_image: ['', Validators.maxLength(STOREFRONT_TEXT_MAX_LENGTH)],
    custom_css: [''],
    /** Edited as `platform=url` lines: the API declares no shape for this. */
    social_links: [''],
  });

  constructor() {
    this.reload();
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
          this.settings.set(settings ?? null);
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
    const links = parseSocialLinks(raw.social_links);

    if (links === null) {
      // `begin` already flipped `busy`; releasing it keeps the save button live.
      this.submitState.finish();
      setControlApiError(this.form.controls.social_links, 'storefront.settings.errors.socialLinks');
      this.submitState.setFormError('storefront.settings.errors.socialLinks');
      return;
    }

    this.api
      .updateSettings(
        {
          announcement_bar_enabled: raw.announcement_bar_enabled,
          announcement_bar_text: blankToNull(raw.announcement_bar_text),
          announcement_bar_url: blankToNull(raw.announcement_bar_url),
          maintenance_mode: raw.maintenance_mode,
          maintenance_message: blankToNull(raw.maintenance_message),
          cookie_consent_enabled: raw.cookie_consent_enabled,
          footer_copyright_text: blankToNull(raw.footer_copyright_text),
          // Paths, not URLs — the resolved URLs are read-only.
          logo: blankToNull(raw.logo),
          favicon: blankToNull(raw.favicon),
          og_default_image: blankToNull(raw.og_default_image),
          custom_css: blankToNull(raw.custom_css),
          social_links: Object.keys(links).length > 0 ? links : null,
        },
        formWriteOptions(),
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
          const validationAliases = Object.fromEntries(
            Object.keys(error.errors ?? {})
              .filter((key) => key.startsWith('social_links.'))
              .map((key) => [key, 'social_links']),
          );
          this.submitState.fail(error, { form: this.form, validationAliases });
        },
      });
  }

  /**
   * The message for one control — a local rule, or the 422 line
   * `submitState.fail` wrote onto it.
   */
  controlError(path: StorefrontSettingsField): string | null {
    const control = this.form.get(path);
    return control ? fieldError(control) : null;
  }

  private patch(settings: StorefrontSettings | undefined): void {
    this.form.reset({
      announcement_bar_enabled: settings?.announcement_bar_enabled ?? false,
      announcement_bar_text: settings?.announcement_bar_text ?? '',
      announcement_bar_url: settings?.announcement_bar_url ?? '',
      maintenance_mode: settings?.maintenance_mode ?? false,
      maintenance_message: settings?.maintenance_message ?? '',
      cookie_consent_enabled: settings?.cookie_consent_enabled ?? false,
      footer_copyright_text: settings?.footer_copyright_text ?? '',
      // The API returns no editable path, only the resolved URL, so these
      // start blank on every load and are written only when typed.
      logo: '',
      favicon: '',
      og_default_image: '',
      custom_css: settings?.custom_css ?? '',
      social_links: formatSocialLinks(settings?.social_links),
    });
    this.form.markAsPristine();
  }
}

function blankToNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** `platform=url` per line → the object the API stores. */
function formatSocialLinks(links: Record<string, string> | null | undefined): string {
  if (!links) {
    return '';
  }
  return Object.entries(links)
    .map(([platform, url]) => `${platform}=${url}`)
    .join('\n');
}

/** Returns `null` when a line is not `key=value`, so the form can say so. */
function parseSocialLinks(value: string): Record<string, string> | null {
  const entries: [string, string][] = [];

  for (const line of value.split('\n')) {
    const trimmed = line.trim();
    if (trimmed.length === 0) {
      continue;
    }

    const separator = trimmed.indexOf('=');
    const platform = separator > 0 ? trimmed.slice(0, separator).trim() : '';
    const url = separator > 0 ? trimmed.slice(separator + 1).trim() : '';
    if (!platform || url.length > 2048 || !/^https?:\/\//i.test(url)) {
      return null;
    }

    try {
      new URL(url);
    } catch {
      return null;
    }

    entries.push([platform, url]);
  }

  return Object.fromEntries(entries);
}
