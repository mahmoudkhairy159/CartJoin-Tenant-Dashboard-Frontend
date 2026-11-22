import { BidiTranslateComponent } from '@shared/components/bidi-translate/bidi-translate.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, catchError, map, of, switchMap, throwError } from 'rxjs';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import {
  HOME_LABEL_MAX_LENGTH,
  HOME_SECTION_LIMIT_MAX,
  HOME_SECTION_LIMIT_MIN,
  HOME_SECTION_TYPES,
  HomeSection,
  HomeSectionType,
  HomeLayoutWorkspace,
  pruneSection,
  sectionUsesCategory,
  sectionUsesLimit,
  sectionUsesPlacement,
} from '@domain/models/storefront.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PageStatus } from '@shared/utils/page-status';
import { StorefrontApiService } from '../../services/storefront-api.service';
import { createStorefrontPreview } from '../../services/storefront-preview';
import { DESIGN_LOCALES, DesignLocale } from '../../storefront-design.model';
import { StorefrontPreviewControlsComponent } from '../storefront-preview-controls.component';
import { StorefrontPublicationsComponent } from '../storefront-publications.component';

/** The per-section keys `UpdateHomeConfigRequest` validates. */
export type HomeSectionField = 'type' | 'placement' | 'category_id' | 'label' | 'limit' | `labels.${DesignLocale}`;

const SECTION_FIELDS: readonly HomeSectionField[] = [
  'type',
  'placement',
  'category_id',
  'label',
  'labels.en',
  'labels.ar',
  'limit',
];

/** `home_config.sections.3.limit` → `3.limit`; anything else → null. */
function sectionErrorKey(field: string): string | null {
  const match = /^home_config\.sections\.(\d+)\.([a-z_.]+)$/.exec(field);
  if (!match) {
    return null;
  }
  const [, index, name] = match;
  return SECTION_FIELDS.includes(name as HomeSectionField) ? `${index}.${name}` : null;
}

/**
 * The storefront home page, as an ordered list of sections.
 *
 * `home_config` is a free JSON column with a **flat** validation whitelist:
 * every optional key is accepted on every section type, so nothing stops a
 * `category_id` being stored on a `featured_products` section. The editor
 * shows only the fields a type actually uses and prunes the rest on save, so
 * the stored layout says what it means.
 *
 * Order is the array order — there is no sort field — so moving a section is a
 * local array move and the whole list is submitted at once.
 *
 * The section list is edited as signal state rather than a reactive form: the
 * shape is a variable-length array of heterogeneous records, which a
 * `FormArray` of `FormGroup`s would model worse than the data does.
 *
 * That is also why a 422 is unpacked by hand. `UpdateHomeConfigRequest`
 * validates `home_config.sections.*.{type,placement,category_id,label,limit}`,
 * so the error keys carry the section index — and without a `FormGroup` to map
 * them onto, they are parsed into `{index}.{field}` and rendered beside the
 * field they name. Anything that does not match that shape (a `home_config` or
 * `home_config.sections` error) stays in the page summary.
 */
@Component({
  selector: 'app-storefront-home',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BidiTranslateComponent,
    FormsModule,
    TranslatePipe,
    MatButtonModule,
    MatSelectModule,
    ActionButtonComponent,
    AlertComponent,
    EntityCardComponent,
    EntityLinkComponent,
    EntitySelectComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    StorefrontPreviewControlsComponent,
    StorefrontPublicationsComponent,
  ],
  templateUrl: './storefront-home.component.html',
  styleUrl: './storefront-home.component.scss',
})
export class StorefrontHomeComponent implements CanLeaveWithUnsavedChanges {
  private readonly api = inject(StorefrontApiService);
  private readonly i18n = inject(I18nService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly submitState = createAsyncFormSubmit();
  private readonly popup = createStorefrontPreview();

  readonly sectionTypes = HOME_SECTION_TYPES;
  readonly placements = ['HOMEPAGE_HERO', 'HOMEPAGE_PROMO'].map((name) => ({
    key: name.toLowerCase(),
    label: `banners.placement.${name}`,
  }));
  readonly placementKeys = new Set(this.placements.map(({ key }) => key));
  readonly categorySource: EntitySelectSource = (query) => this.api.homeCategories(query);
  readonly labelMaxLength = HOME_LABEL_MAX_LENGTH;
  readonly limitMin = HOME_SECTION_LIMIT_MIN;
  readonly limitMax = HOME_SECTION_LIMIT_MAX;

  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');

  readonly sections = signal<readonly HomeSection[]>([]);
  readonly workspace = signal<HomeLayoutWorkspace | null>(null);
  readonly conflict = signal(false);
  readonly previewStatus = this.popup.status;
  readonly previewPending = this.popup.pending;
  readonly locales = DESIGN_LOCALES;
  readonly previewLocale = signal<DesignLocale>(this.i18n.language());
  readonly previewMobile = signal(false);
  readonly canPublish = computed(() => {
    const state = this.workspace();
    return !!state && (state.published_home_config === null ||
      JSON.stringify(state.published_home_config.sections ?? []) !== JSON.stringify(state.home_config.sections ?? []));
  });
  /** 422 messages keyed `{index}.{field}`, so each lands beside its own input. */
  private readonly sectionErrors = signal<Readonly<Record<string, string>>>({});
  private readonly dirty = signal(false);

  readonly typeLabels = translatedComputed<Record<string, string>>(() =>
    Object.fromEntries(
      HOME_SECTION_TYPES.map((type) => [
        type,
        this.i18n.instant(`storefront.home.sectionTypes.${type}`),
      ]),
    ),
  );

  readonly isEmpty = computed(() => this.sections().length === 0);

  readonly usesPlacement = sectionUsesPlacement;
  readonly usesCategory = sectionUsesCategory;
  readonly usesLimit = sectionUsesLimit;

  constructor() {
    this.reload();
  }

  hasUnsavedChanges(): boolean {
    return this.dirty();
  }

  /** The server's message for one field of one section, if it named it. */
  sectionError(index: number, field: HomeSectionField): string | null {
    return this.sectionErrors()[`${index}.${field}`] ?? null;
  }

  localizedLabelError(index: number, locale: DesignLocale): string | null {
    return this.sectionError(index, `labels.${locale}`);
  }

  reload(): void {
    this.status.set('loading');
    this.submitState.setFormError(null);
    this.api
      .showHomeEditor()
      .pipe(
        map((workspace) => ({ workspace, config: workspace?.home_config })),
        catchError((error: ApiError) => error.statusCode === 404
          ? this.api.showHomeConfig().pipe(map((config) => ({ workspace: undefined, config })))
          : throwError(() => error)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ workspace, config }) => {
          this.workspace.set(workspace ?? null);
          this.sections.set(config?.sections ?? []);
          this.sectionErrors.set({});
          this.dirty.set(false);
          this.conflict.set(false);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          this.loadError.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }

  addSection(): void {
    this.sections.update((current) => [...current, { type: 'featured_products', limit: 8 }]);
    this.dirty.set(true);
  }

  removeSection(index: number): void {
    this.sections.update((current) => current.filter((_, position) => position !== index));
    this.dirty.set(true);
  }

  /** Order is the array order — there is no sort field to set. */
  move(index: number, delta: number): void {
    const current = [...this.sections()];
    const target = index + delta;
    if (target < 0 || target >= current.length) {
      return;
    }

    const [moved] = current.splice(index, 1);
    if (moved) {
      current.splice(target, 0, moved);
    }
    this.sections.set(current);
    this.dirty.set(true);
  }

  /** Changing the type drops the fields the new type does not use. */
  setType(index: number, type: HomeSectionType): void {
    this.patchSection(index, (section) => pruneSection({ ...section, type }));
  }

  setPlacement(index: number, placement: string): void {
    this.patchSection(index, (section) => ({ ...section, placement }));
  }

  setLabel(index: number, label: string): void {
    this.patchSection(index, (section) => ({ ...section, label }));
  }

  setLocalizedLabel(index: number, locale: DesignLocale, label: string): void {
    this.patchSection(index, (section) => ({
      ...section,
      labels: { ...section.labels, [locale]: label.trim() || null },
    }));
  }

  setCategoryId(index: number, categoryId: number | null): void {
    this.patchSection(index, (section) => ({ ...section, category_id: categoryId }));
  }

  setLimit(index: number, value: string): void {
    const parsed = Number.parseInt(value, 10);
    this.patchSection(index, (section) => ({
      ...section,
      limit: Number.isSafeInteger(parsed) ? parsed : null,
    }));
  }

  submit(): void {
    if (this.conflict()) return;
    if (!this.submitState.beginRequest()) {
      return;
    }

    this.sectionErrors.set({});

    const edited = this.sections();
    const sections = edited.map(pruneSection);
    for (const [index, section] of sections.entries()) {
      const invalid = this.invalidField(section);
      if (invalid) {
        this.sectionErrors.set({
          [`${index}.${invalid}`]:
            invalid === 'limit' ? 'storefront.home.hints.limit' : 'validation.required',
        });
        this.submitState.finish();
        this.submitState.setFormError('storefront.home.errors.incompleteSection');
        return;
      }
    }

    const state = this.workspace();
    if (state) {
      this.applyWrite(
        this.api.saveHomeDraft(state.revision, { home_config: { sections } }, formWriteOptions()),
        'storefront.publications.savedDraft',
      );
      return;
    }

    this.api
      // `home_config` is `required` on this route, so an empty layout still
      // sends the wrapper with an empty section list rather than nothing.
      .updateHomeConfig({ home_config: { sections } }, formWriteOptions())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (config) => {
          this.submitState.finish();
          this.toast.success('storefront.home.saved');
          if (this.sections() === edited) {
            this.sections.set(config?.sections ?? sections);
            this.dirty.set(false);
          }
        },
        error: (error: ApiError) => {
          this.submitState.fail(error, { defaultMessage: 'errors.generic' });
          this.applyFieldErrors(error);
        },
      });
  }

  preview(): void {
    const state = this.workspace();
    if (!state || this.busy() || this.dirty() || this.conflict() || this.previewPending()) return;
    const locale = this.previewLocale();
    this.popup.open({
      url: state.preview_url,
      tenantKey: state.preview_tenant_key,
      path: '/',
      area: 'home',
      locale,
      mobile: this.previewMobile(),
    }, this.api.previewHome(state.revision, locale)
      .pipe(map((home) => home ? { home } : undefined)));
  }

  publish(): void {
    const state = this.workspace();
    if (!state || this.dirty() || this.conflict() || !this.canPublish() || !this.submitState.beginRequest()) return;
    this.applyWrite(this.api.publishHome(state.revision, formWriteOptions()), 'storefront.publications.published');
  }

  restore(id: number): void {
    const state = this.workspace();
    if (!state || this.dirty() || this.conflict() || !this.submitState.beginRequest()) return;
    this.applyWrite(this.api.restoreHome(state.revision, id, formWriteOptions()), 'storefront.publications.restored');
  }

  private applyWrite(request: Observable<HomeLayoutWorkspace | undefined>, success: string): void {
    const edited = this.sections();
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (state) => {
        this.submitState.finish();
        if (!state) {
          this.submitState.setFormError('errors.generic');
          return;
        }
        this.workspace.set(state);
        if (this.sections() === edited) {
          this.sections.set(state.home_config.sections ?? []);
          this.dirty.set(false);
        }
        this.toast.success(success);
      },
      error: (error: ApiError) => {
        if (error.statusCode === 409) {
          this.conflict.set(true);
          this.submitState.finish();
          this.submitState.setFormError('storefront.design.conflict');
          return;
        }
        this.submitState.fail(error, { defaultMessage: 'errors.generic' });
        this.applyFieldErrors(error);
      },
    });
  }

  /**
   * Splits a 422 into per-section messages. A key that does not name a section
   * field is left to the page summary `submitState.fail` already set.
   */
  private applyFieldErrors(error: ApiError): void {
    if (error.statusCode !== 422 || !error.errors) {
      return;
    }

    const mapped: Record<string, string> = {};
    for (const [field, messages] of Object.entries(error.errors)) {
      const key = sectionErrorKey(field);
      const message = Array.isArray(messages) ? messages[0] : messages;
      if (key && typeof message === 'string') {
        mapped[key] = message;
      }
    }
    this.sectionErrors.set(mapped);
  }

  /** The fields the chosen type needs before the API will accept the section. */
  private invalidField(section: HomeSection): HomeSectionField | null {
    if (sectionUsesPlacement(section.type) && !section.placement) {
      return 'placement';
    }
    if (sectionUsesCategory(section.type) && !section.category_id) {
      return 'category_id';
    }
    if (
      sectionUsesLimit(section.type) &&
      section.limit !== null &&
      section.limit !== undefined &&
      (section.limit < HOME_SECTION_LIMIT_MIN || section.limit > HOME_SECTION_LIMIT_MAX)
    ) {
      return 'limit';
    }
    return null;
  }

  /**
   * The patch is a function of the current section rather than a finished
   * object, so the section is never read back out of the array by index — the
   * one place it could be `undefined`.
   */
  private patchSection(index: number, patch: (section: HomeSection) => HomeSection): void {
    this.sections.update((current) =>
      current.map((section, position) => (position === index ? patch(section) : section)),
    );
    // Editing the section makes the server's verdict on it stale.
    this.sectionErrors.set({});
    this.dirty.set(true);
  }
}
