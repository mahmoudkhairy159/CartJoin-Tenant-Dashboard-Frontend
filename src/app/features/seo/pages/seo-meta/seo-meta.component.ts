import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import {
  SeoEntityType,
  SeoEntityTypeLabels,
  SeoEntityTypeValues,
} from '@domain/enums/seo-entity-type';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import {
  SEO_ENTITY_SLUGS,
  SEO_META_DESCRIPTION_MAX_LENGTH,
  SEO_META_KEYWORDS_MAX_LENGTH,
  SEO_META_TITLE_MAX_LENGTH,
  SEO_META_URL_MAX_LENGTH,
  SeoLocale,
  SeoMeta,
  seoEntitySlug,
} from '@domain/models/seo.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { JsonViewerComponent } from '@shared/components/json-viewer/json-viewer.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { EntityType } from '@shared/utils/entity-destinations';
import { SeoApiService } from '../../services/seo-api.service';

/**
 * The override fields, named exactly as `UpdateSeoMetaRequest` validates them —
 * so a 422 keyed by one of these reaches the control it belongs to.
 */
type SeoMetaField = 'title' | 'description' | 'keywords' | 'og_image' | 'canonical_url' | 'noindex';
type SeoIndexing = 'inherit' | 'hide' | 'show';
const SEO_LOCALES = ['en', 'ar'] as const;

/** The permission-gated detail destination for each SEO entity type. */
export function seoEntityDestination(type: SeoEntityType): EntityType | null {
  switch (type) {
    case SeoEntityType.PRODUCT:
      return 'product';
    case SeoEntityType.CATEGORY:
      return 'category';
    case SeoEntityType.PAGE:
      return 'cms-page';
    case SeoEntityType.BRAND:
      return 'brand';
    default:
      return null;
  }
}

/**
 * Per-entity meta overrides.
 *
 * The API has no "list of overrides" route — meta is addressed one entity at a
 * time as `/seo/meta/{slug}/{id}` — so this screen asks which entity to open
 * rather than showing a table that does not exist.
 *
 * The form edits raw overrides for one language. The preview shows effective
 * metadata, which can include values inherited from the resource.
 */
@Component({
  selector: 'app-seo-meta',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatSelectModule,
    ActionButtonComponent,
    AlertComponent,
    EntityCardComponent,
    EntityLinkComponent,
    EntitySelectComponent,
    JsonViewerComponent,
    LoadingBlockComponent,
  ],
  templateUrl: './seo-meta.component.html',
  styleUrl: './seo-meta.component.scss',
})
export class SeoMetaComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(SeoApiService);
  private readonly i18n = inject(I18nService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly submitState = createAsyncFormSubmit();

  readonly entityTypes = SeoEntityTypeValues;
  readonly locales = SEO_LOCALES;
  readonly previewFields = [
    ['title', 'metaTitle'],
    ['description', 'metaDescription'],
    ['keywords', 'keywords'],
    ['canonical_url', 'canonicalUrl'],
    ['og_image_url', 'ogImage'],
  ] as const;
  readonly titleMaxLength = SEO_META_TITLE_MAX_LENGTH;
  readonly descriptionMaxLength = SEO_META_DESCRIPTION_MAX_LENGTH;
  readonly keywordsMaxLength = SEO_META_KEYWORDS_MAX_LENGTH;
  readonly urlMaxLength = SEO_META_URL_MAX_LENGTH;

  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  readonly loading = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly meta = signal<SeoMeta | null>(null);
  readonly lookupType = signal<SeoEntityType>(SeoEntityType.PRODUCT);
  readonly lookupOption = signal<DropdownOption | null>(null);
  readonly loadedLocale = signal<SeoLocale>(this.i18n.language());
  private readonly loadedEntityName = signal<string | null>(null);

  readonly entitySource: EntitySelectSource = (query) =>
    this.api.listMetaEntities(seoEntitySlug(this.lookupType()), query);

  readonly entityTypeLabels = translatedComputed<Record<string | number, string>>(() =>
    Object.fromEntries(
      SeoEntityTypeValues.map((value) => [value, this.i18n.instant(`seo.entityTypes.${value}`)]),
    ),
  );

  readonly lookupForm = this.fb.group({
    entity_type: this.fb.control<SeoEntityType>(SeoEntityType.PRODUCT, Validators.required),
    entity_id: this.fb.control<number | null>(null, [Validators.required, Validators.min(1)]),
    locale: this.fb.control<SeoLocale>(this.i18n.language()),
  });

  readonly form = this.fb.group({
    title: ['', Validators.maxLength(SEO_META_TITLE_MAX_LENGTH)],
    description: ['', Validators.maxLength(SEO_META_DESCRIPTION_MAX_LENGTH)],
    keywords: ['', Validators.maxLength(SEO_META_KEYWORDS_MAX_LENGTH)],
    og_image: ['', Validators.maxLength(SEO_META_URL_MAX_LENGTH)],
    canonical_url: ['', Validators.maxLength(SEO_META_URL_MAX_LENGTH)],
    noindex: this.fb.control<SeoIndexing>('inherit'),
  });

  /**
   * The record the loaded block belongs to, for the reference link.
   *
   * `entity_type` comes back as the slug the request used, so it is matched
   * against the generated enum's slug map rather than a literal. A type the
   * map does not know resolves to nothing at all.
   */
  readonly metaSubject = computed<{
    label: string;
    id: number | null;
    destination: EntityType | null;
  } | null>(() => {
    const meta = this.meta();
    if (!meta) {
      return null;
    }
    const entityType = SeoEntityTypeValues.find(
      (value) => SEO_ENTITY_SLUGS[value] === meta.entity_type,
    );
    if (entityType === undefined) {
      return null;
    }
    // The generated label is the fallback when the catalogue has no entry.
    const name = this.entityTypeLabels()[entityType] ?? SeoEntityTypeLabels[entityType];
    return {
      label:
        this.loadedEntityName() ?? (meta.entity_id === null ? name : `${name} #${meta.entity_id}`),
      id: meta.entity_id,
      destination: seoEntityDestination(entityType),
    };
  });

  constructor() {
    this.lookupForm.controls.entity_type.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((type) => {
        if (this.lookupType() === type) {
          return;
        }

        this.lookupType.set(type);
        this.lookupForm.controls.entity_id.reset();
        this.lookupOption.set(null);
        this.loadError.set(null);
      });
  }

  /**
   * Only edits to the override form can be lost on navigation.
   */
  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  /**
   * The message for one control — a local rule, or the 422 line
   * `submitState.fail` wrote onto it.
   */
  controlError(path: SeoMetaField): string | null {
    const control = this.form.get(path);
    return control ? fieldError(control) : null;
  }

  /** True once a block has been loaded and the editor is worth showing. */
  hasMeta(): boolean {
    return this.meta() !== null;
  }

  /** Whether the selected language has any of its own values. */
  isOverridden(): boolean {
    return Object.values(this.meta()?.overrides ?? {}).some((value) => value != null);
  }

  load(): void {
    if (this.loading() || this.busy() || this.form.dirty) {
      return;
    }

    this.lookupForm.markAllAsTouched();
    const { entity_type: entityType, entity_id: entityId, locale } = this.lookupForm.getRawValue();
    if (this.lookupForm.invalid || entityId === null) {
      return;
    }

    const option = this.lookupOption();
    const name = option?.id === entityId ? option.name : null;
    this.loading.set(true);
    this.loadError.set(null);
    this.submitState.setFormError(null);

    this.api
      // Never a literal: an unrecognised slug 404s.
      .showMeta(seoEntitySlug(entityType), entityId, locale)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (meta) => {
          this.loading.set(false);
          this.loadedEntityName.set(name);
          this.loadedLocale.set(meta?.locale ?? locale);
          this.meta.set(meta ?? null);
          this.patch(meta);
        },
        error: (error: ApiError) => {
          this.loading.set(false);
          this.meta.set(null);
          // 404 here means the entity type is unknown or the entity is not
          // this tenant's — the API does not distinguish, and neither does the
          // copy.
          this.loadError.set(
            error.statusCode === 404
              ? 'seo.meta.errors.notFound'
              : error.message || 'errors.generic',
          );
        },
      });
  }

  submit(): void {
    const current = this.meta();
    if (
      !current?.entity_type ||
      current.entity_id === null ||
      this.loading() ||
      !this.submitState.begin(this.form)
    ) {
      return;
    }

    const raw = this.form.getRawValue();

    this.api
      .updateMeta(
        current.entity_type,
        current.entity_id,
        {
          title: raw.title.trim() || null,
          description: raw.description.trim() || null,
          keywords: raw.keywords.trim() || null,
          og_image: raw.og_image.trim() || null,
          canonical_url: raw.canonical_url.trim() || null,
          noindex: raw.noindex === 'inherit' ? null : raw.noindex === 'hide',
        },
        { ...formWriteOptions(), locale: this.loadedLocale() },
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.submitState.finish();
          this.form.markAsPristine();
          this.toast.success('seo.meta.saved');
          if (updated) {
            this.meta.set(updated);
            this.patch(updated);
          }
        },
        error: (error: ApiError) => {
          this.submitState.fail(error, { form: this.form, defaultMessage: 'errors.generic' });
        },
      });
  }

  discardEdits(): void {
    this.patch(this.meta() ?? undefined);
    this.submitState.setFormError(null);
  }

  resetOverrides(): void {
    this.form.reset();
    this.form.markAsDirty();
    this.submitState.setFormError(null);
  }

  private patch(meta: SeoMeta | undefined): void {
    const overrides = meta?.overrides;
    this.form.reset({
      title: overrides?.title ?? '',
      description: overrides?.description ?? '',
      keywords: overrides?.keywords ?? '',
      og_image: overrides?.og_image ?? '',
      canonical_url: overrides?.canonical_url ?? '',
      noindex: overrides?.noindex == null ? 'inherit' : overrides.noindex ? 'hide' : 'show',
    });
    this.form.markAsPristine();
  }
}
