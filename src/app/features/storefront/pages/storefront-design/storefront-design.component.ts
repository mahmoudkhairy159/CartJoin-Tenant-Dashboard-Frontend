import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, of } from 'rxjs';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { ApiError } from '@core/models/api-error.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { ImageUploadComponent } from '@shared/components/image-upload/image-upload.component';
import { formWriteOptions } from '@shared/forms/form-write-options';

import { StorefrontApiService } from '../../services/storefront-api.service';
import { createStorefrontPreview } from '../../services/storefront-preview';
import { StorefrontPublicationsComponent } from '../storefront-publications.component';
import { StorefrontPreviewControlsComponent } from '../storefront-preview-controls.component';
import {
  CHROME_FIELDS,
  COLOR_FIELDS,
  DESIGN_COLOR_DEFAULTS,
  DESIGN_LOCALES,
  DESIGN_SECTIONS,
  DESIGN_TEMPLATES,
  DESIGN_THEMES,
  DesignLocale,
  DesignTemplate,
  HERO_FIELDS,
  TEMPLATE_FIELDS,
  StorefrontDesign,
  StorefrontDesignWorkspace,
} from '../../storefront-design.model';

const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const HERO_LIMITS = { heading: 180, description: 1200, primary_label: 80, secondary_label: 80 };
const SITE_NAME_LIMIT = 120;
const LOGO_URL_LIMIT = 2048;
const ANNOUNCEMENT_LIMIT = 255;
const PREVIEW_PAGES = [
  { path: '/', template: 'home' },
  { path: '/shop', template: 'shop' },
  { path: '/product', template: 'product' },
  { path: '/vendor', template: 'vendors' },
  { path: '/brands', template: 'brands' },
  { path: '/flash', template: 'flash' },
  { path: '/branches', template: 'branches' },
  { path: '/faqs', template: 'faqs' },
  { path: '/journal', template: 'journal' },
  { path: '/cart', template: 'cart' },
  { path: '/checkout', template: 'checkout' },
  { path: '/auth/sign-in', template: 'sign_in' },
  { path: '/auth/forgot', template: 'forgot' },
  { path: '/track', template: 'tracking' },
  { path: '/maintenance', template: 'maintenance' },
  { path: '/design-preview-not-found', template: 'not_found' },
] as const satisfies readonly { path: string; template: DesignTemplate | 'home' }[];
type PreviewPath = (typeof PREVIEW_PAGES)[number]['path'];

@Component({
  selector: 'app-storefront-design',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    ActionButtonComponent,
    AlertComponent,
    EntityCardComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    ImageUploadComponent,
    StorefrontPublicationsComponent,
    StorefrontPreviewControlsComponent,
  ],
  templateUrl: './storefront-design.component.html',
  styleUrl: './storefront-design.component.scss',
})
export class StorefrontDesignComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(StorefrontApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly popup = createStorefrontPreview();

  readonly uploadingAsset = signal<string | null>(null);
  readonly colorDefaults = DESIGN_COLOR_DEFAULTS;
  readonly assetControl = (asset: 'logo_url' | 'favicon_url' | 'share_image_url') =>
    asset === 'logo_url' ? this.form.controls.logo_url : this.form.controls.chrome.controls[asset];
  readonly assetPreviews = (asset: 'logo_url' | 'favicon_url' | 'share_image_url') => {
    const url = this.assetControl(asset).value;
    return url ? [{ url }] : [];
  };

  readonly workspace = signal<StorefrontDesignWorkspace | null>(null);
  readonly busy = signal(false);
  readonly loadError = signal('');
  readonly errors = signal<string[]>([]);
  readonly conflict = signal(false);
  readonly feedback = signal('');
  readonly previewStatus = this.popup.status;
  readonly previewPending = this.popup.pending;
  readonly previewLocale = signal<DesignLocale>('en');
  readonly previewMobile = signal(false);
  readonly announcementLimit = ANNOUNCEMENT_LIMIT;
  readonly locales = DESIGN_LOCALES;
  readonly themes = DESIGN_THEMES;
  readonly heroFields = HERO_FIELDS;
  readonly colorFields = COLOR_FIELDS;
  readonly chromeFields = CHROME_FIELDS;
  readonly templateFields = TEMPLATE_FIELDS;
  readonly templates = DESIGN_TEMPLATES;
  readonly sections = DESIGN_SECTIONS;
  readonly previewPages = PREVIEW_PAGES;
  readonly selectedTemplate = signal<DesignTemplate>('shop');
  readonly previewPath = signal<PreviewPath>('/');
  readonly previewProductSlug = signal('');
  readonly validPreviewPath = computed(
    () =>
      this.previewPath() !== '/product' ||
      /^[\p{L}\p{N}][\p{L}\p{N}_-]{0,254}$/u.test(this.previewProductSlug().trim()),
  );
  readonly heroLimits = HERO_LIMITS;
  readonly siteNameLimit = SITE_NAME_LIMIT;
  readonly logoUrlLimit = LOGO_URL_LIMIT;

  readonly form = this.fb.group({
    site_name: ['', Validators.maxLength(SITE_NAME_LIMIT)],
    logo_url: this.assetUrlControl(),
    announcement_text: this.fb.group(
      mapFields(DESIGN_LOCALES, () => this.fb.control('', Validators.maxLength(ANNOUNCEMENT_LIMIT))),
    ),
    hero: this.fb.group({ en: this.heroForm(), ar: this.heroForm() }),
    colors: this.fb.group({ noir: this.colorForm(), ivory: this.colorForm() }),
    chrome: this.fb.group(mapFields(CHROME_FIELDS, () => this.assetUrlControl())),
    templates: this.fb.group(
      mapFields(DESIGN_TEMPLATES, () =>
        this.fb.group(mapFields(DESIGN_LOCALES, () => this.templateCopyForm())),
      ),
    ),
    sections: this.fb.group(
      mapFields(DESIGN_SECTIONS, () => this.fb.control<boolean | null>(null)),
    ),
  });

  readonly changesToPublish = computed(() => {
    const state = this.workspace();
    return (
      !!state &&
      (!!state.has_banner_changes || stableDesign(state.draft) !== stableDesign(state.published))
    );
  });

  readonly hasOverrides = computed(() => {
    const draft = this.workspace()?.draft;
    return !!draft && stableDesign(draft) !== stableDesign({});
  });

  constructor() {
    this.reload();
  }

  hasUnsavedChanges(): boolean {
    const state = this.workspace();
    return !!state && stableDesign(this.form.getRawValue()) !== stableDesign(state.draft);
  }

  reload(): void {
    this.busy.set(true);
    this.loadError.set('');
    this.api
      .showDesign()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (state) => this.apply(state),
        error: (error: ApiError) => {
          this.busy.set(false);
          this.loadError.set(error.message || 'errors.generic');
        },
      });
  }

  save(): void {
    if (this.uploadingAsset() || !this.hasUnsavedChanges() || !this.validateForm()) return;
    this.write(
      (revision) => this.api.updateDesign(revision, this.form.getRawValue(), formWriteOptions()),
      'storefront.design.saved',
    );
  }

  publish(): void {
    if (this.uploadingAsset() || this.hasUnsavedChanges() || !this.changesToPublish()) return;
    this.write(
      (revision) => this.api.publishDesign(revision, formWriteOptions()),
      'storefront.design.published',
    );
  }

  reset(): void {
    if (this.uploadingAsset() || this.hasUnsavedChanges()) return;
    this.write(
      (revision) => this.api.resetDesign(revision, formWriteOptions()),
      'storefront.design.resetDone',
    );
  }

  restore(id: number): void {
    if (this.uploadingAsset() || this.hasUnsavedChanges()) return;
    this.write(
      (revision) => this.api.restoreDesign(revision, id, formWriteOptions()),
      'storefront.publications.restored',
    );
  }

  selectTemplate(key: string): void {
    const template = this.templates.find((item) => item === key);
    if (template) this.selectedTemplate.set(template);
  }

  setColor(control: AbstractControl, value: string): void {
    control.setValue(value);
    control.markAsDirty();
  }

  uploadAsset(asset: 'logo_url' | 'favicon_url' | 'share_image_url', files: readonly File[]): void {
    const file = files[0];
    if (!file || this.uploadingAsset() || this.busy()) return;
    if (file.size > 5 * 1024 * 1024 || !['image/png', 'image/jpeg', 'image/gif', 'image/webp'].includes(file.type)) {
      this.errors.set(['storefront.design.uploadInvalid']);
      return;
    }
    this.uploadingAsset.set(asset);
    this.errors.set([]);
    this.api.uploadDesignAsset(asset, file).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        this.uploadingAsset.set(null);
        if (result?.url) {
          this.assetControl(asset).setValue(result.url);
          this.assetControl(asset).markAsDirty();
        } else {
          this.errors.set(['storefront.design.uploadFailed']);
        }
      },
      error: (error: ApiError) => {
        this.uploadingAsset.set(null);
        this.errors.set([error.message || 'storefront.design.uploadFailed']);
      },
    });
  }

  clearAsset(asset: 'logo_url' | 'favicon_url' | 'share_image_url'): void {
    this.assetControl(asset).setValue('');
    this.assetControl(asset).markAsDirty();
  }

  selectPreviewPath(path: string): void {
    const page = this.previewPages.find((item) => item.path === path);
    if (page) this.previewPath.set(page.path);
  }

  preview(): void {
    const state = this.workspace();
    if (
      !state?.preview_url ||
      !state.preview_tenant_key ||
      this.uploadingAsset() ||
      this.hasUnsavedChanges() ||
      !this.validPreviewPath()
    )
      return;

    const path = this.previewPath() === '/product'
      ? '/product/' + encodeURIComponent(this.previewProductSlug().trim())
      : this.previewPath();
    this.popup.open({
      url: state.preview_url,
      tenantKey: state.preview_tenant_key,
      path,
      locale: this.previewLocale(),
      mobile: this.previewMobile(),
    }, of({ design: state.draft, banners: state.preview_banners }));
  }

  private heroForm() {
    return this.fb.group({
      heading: ['', Validators.maxLength(HERO_LIMITS.heading)],
      description: ['', Validators.maxLength(HERO_LIMITS.description)],
      primary_label: ['', Validators.maxLength(HERO_LIMITS.primary_label)],
      secondary_label: ['', Validators.maxLength(HERO_LIMITS.secondary_label)],
    });
  }

  private templateCopyForm() {
    return this.fb.group({
      heading: ['', Validators.maxLength(HERO_LIMITS.heading)],
      description: ['', Validators.maxLength(HERO_LIMITS.description)],
    });
  }

  private assetUrlControl() {
    return this.fb.control('', [Validators.maxLength(LOGO_URL_LIMIT), httpsAsset]);
  }

  private colorForm() {
    return this.fb.group({
      background: ['', Validators.pattern(HEX_COLOR)],
      text: ['', Validators.pattern(HEX_COLOR)],
      accent: ['', Validators.pattern(HEX_COLOR)],
      accent_text: ['', Validators.pattern(HEX_COLOR)],
    });
  }

  private validateForm(): boolean {
    if (this.form.valid) return true;
    this.form.markAllAsTouched();
    this.errors.set(['storefront.design.validation']);
    return false;
  }

  private write(
    request: (revision: number) => Observable<StorefrontDesignWorkspace | undefined>,
    success: string,
  ): void {
    const state = this.workspace();
    if (!state || this.busy() || this.conflict()) return;
    this.busy.set(true);
    this.feedback.set('');
    this.errors.set([]);
    const edited = stableDesign(this.form.getRawValue());
    request(state.revision)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.apply(updated, stableDesign(this.form.getRawValue()) === edited);
          if (updated) this.feedback.set(success);
        },
        error: (error: ApiError) => {
          this.busy.set(false);
          const conflict = error.statusCode === 409;
          this.conflict.set(conflict);
          this.errors.set(
            conflict
              ? ['storefront.design.conflict']
              : Object.values(error.errors ?? {})
                  .flat()
                  .filter(Boolean)
                  .concat(error.message || 'errors.generic'),
          );
        },
      });
  }

  private apply(state: StorefrontDesignWorkspace | undefined, resetForm = true): void {
    this.busy.set(false);
    if (!state) {
      this.loadError.set('errors.generic');
      return;
    }
    this.workspace.set(state);
    this.conflict.set(false);
    this.errors.set([]);
    this.feedback.set('');
    if (!resetForm) return;
    const draft = state.draft;
    this.form.reset({
      site_name: draft?.site_name ?? '',
      logo_url: draft?.logo_url ?? '',
      announcement_text: formFields(DESIGN_LOCALES, draft?.announcement_text ?? undefined),
      hero: {
        en: formFields(HERO_FIELDS, draft?.hero?.en),
        ar: formFields(HERO_FIELDS, draft?.hero?.ar),
      },
      colors: {
        noir: formFields(COLOR_FIELDS, draft?.colors?.noir),
        ivory: formFields(COLOR_FIELDS, draft?.colors?.ivory),
      },
      chrome: formFields(CHROME_FIELDS, draft?.chrome),
      templates: mapFields(DESIGN_TEMPLATES, (template) =>
        mapFields(DESIGN_LOCALES, (locale) =>
          formFields(TEMPLATE_FIELDS, draft?.templates?.[template]?.[locale]),
        ),
      ),
      sections: mapFields(DESIGN_SECTIONS, (section) => draft?.sections?.[section] ?? null),
    });
  }
}

function formFields<Field extends string>(
  fields: readonly Field[],
  overrides: Partial<Record<Field, string | null>> | undefined,
): Record<Field, string> {
  return mapFields(fields, (field) => overrides?.[field] ?? '');
}

function mapFields<Field extends string, Value>(
  fields: readonly Field[],
  valueFor: (field: Field) => Value,
): Record<Field, Value> {
  return Object.fromEntries(fields.map((field) => [field, valueFor(field)])) as Record<
    Field,
    Value
  >;
}

function httpsAsset(control: AbstractControl<string>) {
  if (!control.value.trim()) return null;
  try {
    const url = new URL(control.value);
    if (
      (url.protocol === 'https:' ||
        (url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname))) &&
      !url.username &&
      !url.password &&
      !control.value.includes('\\')
    ) {
      return null;
    }
  } catch {
    // The field accepts only an absolute HTTPS URL.
  }
  return { httpsAsset: true };
}

function stableDesign(design: StorefrontDesign): string {
  return JSON.stringify([
    design.site_name?.trim() || '',
    design.logo_url?.trim() || '',
    ...DESIGN_LOCALES.map((locale) => design.announcement_text?.[locale]?.trim() || ''),
    ...DESIGN_LOCALES.flatMap((locale) =>
      HERO_FIELDS.map((field) => design.hero?.[locale]?.[field]?.trim() || ''),
    ),
    ...DESIGN_THEMES.flatMap((theme) =>
      COLOR_FIELDS.map((field) => design.colors?.[theme]?.[field]?.trim().toLowerCase() || ''),
    ),
    ...CHROME_FIELDS.map((field) => design.chrome?.[field]?.trim() || ''),
    ...DESIGN_TEMPLATES.flatMap((template) =>
      DESIGN_LOCALES.flatMap((locale) =>
        TEMPLATE_FIELDS.map(
          (field) => design.templates?.[template]?.[locale]?.[field]?.trim() || '',
        ),
      ),
    ),
    ...DESIGN_SECTIONS.map((section) => design.sections?.[section] ?? null),
  ]);
}
