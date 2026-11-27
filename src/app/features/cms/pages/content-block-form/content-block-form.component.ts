import { CmsLivePreviewComponent } from '../../components/cms-live-preview/cms-live-preview.component';
import {
  CmsPreviewBlock,
  CmsPreviewDraft,
  CmsPreviewLocale,
} from '../../components/cms-live-preview/cms-live-preview.model';
import { catchError, map, of, switchMap } from 'rxjs';
import {
  ProductPreview,
  ProductsApiService,
} from '@features/products/services/products-api.service';
import { EntitySelectComponent } from '@shared/components/entity-select/entity-select.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  SecurityContext,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatSelectModule } from '@angular/material/select';
import { DomSanitizer } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { ContentBlockType, ContentBlockTypeValues } from '@domain/enums/content-block-type';
import {
  CMS_MACHINE_KEY_PATTERN,
  CONTENT_BLOCK_KEY_MAX_LENGTH,
  ContentBlock,
  ContentBlockPayload,
  ContentBlockTranslation,
  cmsTranslation,
} from '@domain/models/cms.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import { RichTextInputComponent } from '@shared/components/rich-text-input/rich-text-input.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { cmsSafeUrl, cmsUrlValidator } from '../../cms-url';
import { ContentBlocksApiService } from '../../services/cms-api.service';
import { contentBlockTypeLabels } from '../cms-views';

const LOCALES = ['en', 'ar'] as const;

/**
 * Create or edit one content block.
 *
 * **The key is the block's identity on the storefront.** A template asks for
 * `footer_text`; renaming the block empties wherever it was used, so the edit
 * form says as much next to the field rather than letting a rename pass as an
 * ordinary edit.
 *
 * **Every content field is optional.** The rules mark each locale `nullable`,
 * so a block may be created as a placeholder and filled in later — the form
 * does not invent a requirement the API does not have.
 *
 * The type is a rendering hint, not a validator: HTML and Markdown are
 * interpreted on the storefront, TEXT is shown verbatim. The editor is rich
 * text either way, because that is what the stored string is.
 */
@Component({
  selector: 'app-content-block-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CmsLivePreviewComponent,
    EntitySelectComponent,
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    MatCheckboxModule,
    MatSelectModule,
    ActionButtonComponent,
    AlertComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    NotFoundStateComponent,
    RichTextInputComponent,
  ],
  templateUrl: './content-block-form.component.html',
  styleUrls: ['./content-block-form.component.scss', '../_cms-live-workspace.scss'],
})
export class ContentBlockFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(ContentBlocksApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly submitState = createAsyncFormSubmit();

  readonly keyMaxLength = CONTENT_BLOCK_KEY_MAX_LENGTH;
  readonly types = ContentBlockTypeValues;
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  readonly status = signal<PageStatus>('ready');
  readonly loadError = signal('errors.generic');
  readonly recordId = signal<number | null>(null);

  readonly isCreateMode = computed(() => this.recordId() === null);
  readonly titleKey = computed(() =>
    this.isCreateMode() ? 'contentBlocks.form.createTitle' : 'contentBlocks.form.editTitle',
  );

  readonly typeLabels = translatedComputed(() => contentBlockTypeLabels(this.i18n));
  readonly labels = translatedComputed(() => ({
    en: this.i18n.instant('contentBlocks.form.locales.en'),
    ar: this.i18n.instant('contentBlocks.form.locales.ar'),
  }));

  readonly htmlType = ContentBlockType.HTML;
  readonly imageCtaType = ContentBlockType.IMAGE_CTA;
  readonly productListType = ContentBlockType.PRODUCT_LIST;
  private readonly productsApi = inject(ProductsApiService);
  readonly productSource = this.productsApi.pickerSource;
  readonly selectedProduct = this.fb.control<number | null>(null);
  readonly productIds = signal<readonly number[]>([]);
  private readonly productPreviews = signal<readonly ProductPreview[]>([]);
  readonly productLabels = computed(
    () =>
      new Map(this.productPreviews().map((product) => [product.id, product.name || product.slug])),
  );
  private revision = 0;

  readonly form = this.fb.group({
    key: [
      '',
      [
        Validators.required,
        Validators.maxLength(CONTENT_BLOCK_KEY_MAX_LENGTH),
        Validators.pattern(CMS_MACHINE_KEY_PATTERN),
      ],
    ],
    type: this.fb.control<ContentBlockType>(ContentBlockType.HTML),
    is_active: this.fb.control(false),
    image_url: ['', [Validators.maxLength(2048), cmsUrlValidator({ httpsOnly: true })]],
    // Only submitted (and so only validated) for IMAGE_CTA; see the constructor.
    link_url: [
      '',
      [
        Validators.maxLength(2048),
        (control: AbstractControl) =>
          control.parent?.get('type')?.value === ContentBlockType.IMAGE_CTA
            ? cmsUrlValidator()(control)
            : null,
      ],
    ],
    en: this.localeGroup(),
    ar: this.localeGroup(),
  });

  private readonly liveForm = toSignal(
    this.form.valueChanges.pipe(map(() => this.form.getRawValue())),
    { initialValue: this.form.getRawValue() },
  );

  private readonly liveProducts = computed(() => {
    const previews = new Map(this.productPreviews().map((product) => [product.id, product]));
    return this.productIds().map((id) => previews.get(id));
  });

  readonly liveDraft = computed<CmsPreviewDraft>(() => {
    const form = this.liveForm();
    const formats: Record<number, CmsPreviewBlock['format']> = {
      1: 'html',
      2: 'text',
      3: 'markdown',
      4: 'image_cta',
      5: 'product_list',
    };
    const variant = (locale: CmsPreviewLocale): { block: CmsPreviewBlock } => {
      const content = form[locale];
      const block: CmsPreviewBlock = {
        key: form.key,
        type: form.type,
        format: formats[form.type] ?? 'html',
        title: content.title,
        body: content.content,
        content: content.content,
        // The draft is unsaved, so there is no server-rendered HTML yet: strip
        // it through Angular's allowlist sanitizer before it leaves this frame.
        rendered_html:
          form.type === ContentBlockType.HTML
            ? (this.sanitizer.sanitize(SecurityContext.HTML, content.content) ?? '')
            : undefined,
        image_url: cmsSafeUrl(form.image_url, { httpsOnly: true }),
        image_alt: content.image_alt || null,
        link_url: cmsSafeUrl(form.link_url),
        cta_label: content.cta_label || null,
        products: this.liveProducts().flatMap((product) => {
          if (!product?.slug) return [];
          return [
            {
              id: product.id,
              title: product.name || product.slug,
              slug: product.slug,
              href: '/product/' + encodeURIComponent(product.slug),
              image_url: product.image_url,
            },
          ];
        }),
      };
      return { block };
    };
    return { en: variant('en'), ar: variant('ar') };
  });

  constructor() {
    toObservable(this.productIds)
      .pipe(
        switchMap((ids) => {
          const retained = this.productPreviews().filter((product) => ids.includes(product.id));
          const missingIds = ids.filter((id) => !retained.some((product) => product.id === id));
          return missingIds.length
            ? this.productsApi.previewProducts(missingIds).pipe(
                map((products) => [...retained, ...(products ?? [])]),
                catchError(() => of(retained)),
              )
            : of(retained);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((products) => this.productPreviews.set(products));

    this.form.controls.type.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.form.controls.link_url.updateValueAndValidity());
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.recordId.set(numericRouteId(params.get('id')));
      this.reload();
    });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  backToList(): void {
    void this.router.navigate(['/cms/content-blocks']);
  }

  reload(): void {
    const id = this.recordId();
    if (id === null) {
      this.status.set('ready');
      return;
    }

    this.status.set('loading');
    this.api
      .show(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (block) => {
          if (!block) {
            this.status.set('not-found');
            return;
          }
          this.patch(block);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            return;
          }
          this.loadError.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }

  submit(): void {
    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    const raw = this.form.getRawValue();
    const payload: ContentBlockPayload = {
      key: raw.key.trim(),
      type: raw.type,
      is_active: (raw.is_active ? 1 : 0) as 0 | 1,
      ...(this.recordId() !== null ? { revision: this.revision } : {}),
      image_url: raw.image_url.trim() || null,
      link_url: raw.type === this.imageCtaType ? raw.link_url.trim() || null : null,
      product_ids: raw.type === this.productListType ? [...this.productIds()] : [],
      en: { ...raw.en, body: raw.en.content },
      ar: { ...raw.ar, body: raw.ar.content },
    };

    const id = this.recordId();
    const request =
      id === null
        ? this.api.createRecord(payload, formWriteOptions())
        : this.api.updateRecord(id, payload, formWriteOptions());

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (saved) => {
        this.submitState.finish();
        this.form.markAsPristine();
        this.toast.success('cmsLive.draftSaved');
        const savedId = saved?.id ?? id;
        if (savedId !== null) {
          void this.router.navigate(['/cms/content-blocks', savedId]);
        } else {
          this.backToList();
        }
      },
      error: (error: ApiError) =>
        this.submitState.fail(error, { form: this.form, defaultMessage: 'errors.generic' }),
    });
  }

  private localeGroup() {
    return this.fb.group({
      title: ['', Validators.maxLength(255)],
      content: ['', Validators.maxLength(32000)],
      image_alt: ['', Validators.maxLength(255)],
      cta_label: ['', Validators.maxLength(255)],
    });
  }

  addProduct(): void {
    const id = this.selectedProduct.value;
    if (id && !this.productIds().includes(id) && this.productIds().length < 12) {
      this.productIds.update((items) => [...items, id]);
      this.selectedProduct.setValue(null);
      this.form.markAsDirty();
    }
  }

  removeProduct(id: number): void {
    this.productIds.update((items) => items.filter((item) => item !== id));
    this.form.markAsDirty();
  }

  private patch(block: ContentBlock): void {
    this.revision = block.revision ?? 0;
    this.productIds.set(block.product_ids ?? []);
    this.form.patchValue({
      image_url: block.image_url ?? '',
      link_url: block.link_url ?? '',
      key: block.key ?? '',
      type: block.type ?? ContentBlockType.HTML,
      is_active: block.is_active === 1,
    });

    for (const locale of LOCALES) {
      const translation: Partial<ContentBlockTranslation> = cmsTranslation(
        block.translations,
        locale,
      );
      this.form.controls[locale].patchValue({
        title: translation.title ?? '',
        content: translation.body ?? translation.content ?? '',
        image_alt: translation.image_alt ?? '',
        cta_label: translation.cta_label ?? '',
      });
    }

    this.form.markAsPristine();
  }
}
