import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { TranslatePipe } from '@ngx-translate/core';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import {
  HOME_LABEL_MAX_LENGTH,
  HOME_PLACEMENT_MAX_LENGTH,
  HOME_SECTION_LIMIT_MAX,
  HOME_SECTION_LIMIT_MIN,
  HOME_SECTION_TYPES,
  HomeSection,
  HomeSectionType,
  pruneSection,
  sectionUsesCategory,
  sectionUsesLimit,
  sectionUsesPlacement,
} from '@domain/models/storefront.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PageStatus } from '@shared/utils/page-status';
import { StorefrontApiService } from '../../services/storefront-api.service';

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
 */
@Component({
  selector: 'app-storefront-home',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    ActionButtonComponent,
    AlertComponent,
    EntityCardComponent,
    EntityLinkComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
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

  readonly sectionTypes = HOME_SECTION_TYPES;
  readonly placementMaxLength = HOME_PLACEMENT_MAX_LENGTH;
  readonly labelMaxLength = HOME_LABEL_MAX_LENGTH;
  readonly limitMin = HOME_SECTION_LIMIT_MIN;
  readonly limitMax = HOME_SECTION_LIMIT_MAX;

  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');

  readonly sections = signal<readonly HomeSection[]>([]);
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

  reload(): void {
    this.status.set('loading');
    this.api
      .showHomeConfig()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (config) => {
          this.sections.set(config?.sections ?? []);
          this.dirty.set(false);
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

  setCategoryId(index: number, value: string): void {
    const parsed = Number.parseInt(value, 10);
    this.patchSection(index, (section) => ({
      ...section,
      category_id: Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null,
    }));
  }

  setLimit(index: number, value: string): void {
    const parsed = Number.parseInt(value, 10);
    this.patchSection(index, (section) => ({
      ...section,
      limit: Number.isSafeInteger(parsed) ? parsed : null,
    }));
  }

  submit(): void {
    if (!this.submitState.beginRequest()) {
      return;
    }

    const sections = this.sections().map(pruneSection);
    const invalid = sections.findIndex((section) => !this.isComplete(section));

    if (invalid >= 0) {
      this.submitState.finish();
      this.submitState.setFormError('storefront.home.errors.incompleteSection');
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
          this.sections.set(config?.sections ?? sections);
          this.dirty.set(false);
        },
        error: (error: ApiError) => {
          this.submitState.fail(error, { defaultMessage: 'errors.generic' });
        },
      });
  }

  /** The fields the chosen type needs before the API will accept the section. */
  private isComplete(section: HomeSection): boolean {
    if (sectionUsesPlacement(section.type) && !section.placement) {
      return false;
    }
    if (sectionUsesCategory(section.type) && !section.category_id) {
      return false;
    }
    if (
      sectionUsesLimit(section.type) &&
      section.limit !== null &&
      section.limit !== undefined &&
      (section.limit < HOME_SECTION_LIMIT_MIN || section.limit > HOME_SECTION_LIMIT_MAX)
    ) {
      return false;
    }
    return true;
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
    this.dirty.set(true);
  }
}
