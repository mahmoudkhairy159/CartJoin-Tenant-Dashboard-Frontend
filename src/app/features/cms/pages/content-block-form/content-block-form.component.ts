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
  styleUrl: './content-block-form.component.scss',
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
  private readonly submitState = createAsyncFormSubmit();

  readonly keyMaxLength = CONTENT_BLOCK_KEY_MAX_LENGTH;
  readonly types = ContentBlockTypeValues;
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  readonly status = signal<PageStatus>('ready');
  readonly loadError = signal('errors.generic');
  private readonly recordId = signal<number | null>(null);

  readonly isCreateMode = computed(() => this.recordId() === null);
  readonly titleKey = computed(() =>
    this.isCreateMode() ? 'contentBlocks.form.createTitle' : 'contentBlocks.form.editTitle',
  );

  readonly typeLabels = translatedComputed(() => contentBlockTypeLabels(this.i18n));
  readonly labels = translatedComputed(() => ({
    en: this.i18n.instant('contentBlocks.form.locales.en'),
    ar: this.i18n.instant('contentBlocks.form.locales.ar'),
  }));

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
    is_active: this.fb.control(true),
    en: this.fb.group({ content: [''] }),
    ar: this.fb.group({ content: [''] }),
  });

  constructor() {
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
      en: { content: raw.en.content },
      ar: { content: raw.ar.content },
    };

    const id = this.recordId();
    const request =
      id === null
        ? this.api.createRecord(payload, formWriteOptions())
        : this.api.updateRecord(id, payload, formWriteOptions());

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.form.markAsPristine();
        this.toast.success(id === null ? 'contentBlocks.created' : 'contentBlocks.updated');
        this.backToList();
      },
      error: (error: ApiError) =>
        this.submitState.fail(error, { form: this.form, defaultMessage: 'errors.generic' }),
    });
  }

  private patch(block: ContentBlock): void {
    this.form.patchValue({
      key: block.key ?? '',
      type: block.type ?? ContentBlockType.HTML,
      is_active: block.is_active === 1,
    });

    for (const locale of LOCALES) {
      const translation: Partial<ContentBlockTranslation> = cmsTranslation(
        block.translations,
        locale,
      );
      this.form.controls[locale].patchValue({ content: translation.content ?? '' });
    }

    this.form.markAsPristine();
  }
}
