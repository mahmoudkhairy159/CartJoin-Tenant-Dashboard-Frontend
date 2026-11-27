import { CmsLivePreviewComponent } from '../../components/cms-live-preview/cms-live-preview.component';
import { CmsMenuLocation, CmsPreviewDraft, CmsPreviewLocale, CmsPreviewMenuItem } from '../../components/cms-live-preview/cms-live-preview.model';
import { map } from 'rxjs';
import { ProductsApiService } from '@features/products/services/products-api.service';
import { BidiTranslateComponent } from '@shared/components/bidi-translate/bidi-translate.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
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
import { NavigationMenuItemLinkType } from '@domain/enums/navigation-menu-item-link-type';
import {
  CMS_MACHINE_KEY_PATTERN,
  NAVIGATION_MENU_ITEM_ENTITY_TYPES,
  NAVIGATION_MENU_ITEM_LABEL_MAX_LENGTH,
  NAVIGATION_MENU_ITEM_TARGETS,
  NAVIGATION_MENU_ITEM_URL_MAX_LENGTH,
  NAVIGATION_MENU_LOCATION_MAX_LENGTH,
  NavigationMenu,
  NavigationMenuItem,
  NavigationMenuItemLinkKind,
  NavigationMenuItemPayload,
  NavigationMenuPayload,
  NavigationMenuTranslation,
  cmsTranslation,
  navigationItemLinkKind,
} from '@domain/models/cms.model';
import { CategoriesApiService } from '@features/categories/services/categories-api.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { EntitySelectComponent } from '@shared/components/entity-select/entity-select.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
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
import { cmsSafeUrl } from '../../cms-url';
import { CmsPagesApiService, NavigationMenusApiService } from '../../services/cms-api.service';

const LOCALES = ['en', 'ar'] as const;

/** One already-saved item, offered as a parent for the others. */
/**
 * Create or edit one navigation menu, together with its items.
 *
 * ⚠️ **Saving replaces the whole item set.** `syncItems` keeps the items the
 * payload names by id, creates the ones without one, and **deletes everything
 * else** — so the editor always submits every row it is showing, and the form
 * is loaded from `show` (the only route that resolves each item's target)
 * rather than from a list row.
 *
 * ⚠️ **A new item cannot be a parent in the same save.** New items are created
 * after the surviving set is read, and any `parent_id` outside that set is
 * nulled — quietly. The parent picker therefore offers only items that already
 * exist, and says why.
 *
 * `sort_order` is the row's position: it is sent explicitly so the order on
 * screen is the order stored, rather than relying on the array index the
 * repository would otherwise fall back to.
 *
 * A link is one of three shapes, and the API infers which from what is set:
 * an internal page or category (`entity_type` + `entity_id`), an external URL
 * (`url`), or a plain label with no destination. The form asks for the shape
 * first so it can send exactly one of them.
 */
@Component({
  selector: 'app-navigation-menu-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CmsLivePreviewComponent,
    BidiTranslateComponent,
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    MatCheckboxModule,
    MatSelectModule,
    ActionButtonComponent,
    AlertComponent,
    EntityLinkComponent,
    EntitySelectComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    NotFoundStateComponent,
    TranslatableInputComponent,
  ],
  templateUrl: './navigation-menu-form.component.html',
  styleUrls: ['./navigation-menu-form.component.scss', '../_cms-live-workspace.scss'],
})
export class NavigationMenuFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(NavigationMenusApiService);
  private readonly pages = inject(CmsPagesApiService);
  private readonly categories = inject(CategoriesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  readonly locationMaxLength = NAVIGATION_MENU_LOCATION_MAX_LENGTH;
  readonly labelMaxLength = NAVIGATION_MENU_ITEM_LABEL_MAX_LENGTH;
  readonly urlMaxLength = NAVIGATION_MENU_ITEM_URL_MAX_LENGTH;
  readonly targets = NAVIGATION_MENU_ITEM_TARGETS;
  readonly entityTypes = NAVIGATION_MENU_ITEM_ENTITY_TYPES;
  readonly linkKinds: readonly NavigationMenuItemLinkKind[] = ['entity', 'external', 'none'];
  readonly cmsPageType = NavigationMenuItemLinkType.CMS_PAGE;
  readonly categoryType = NavigationMenuItemLinkType.CATEGORY;
  readonly productType = NavigationMenuItemLinkType.PRODUCT;
  readonly productSource = inject(ProductsApiService).pickerSource;
  private sequence = 0;
  private revision = 0;
  readonly legacyLocation = signal<string | null>(null);

  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  readonly status = signal<PageStatus>('ready');
  readonly loadError = signal('errors.generic');
  readonly recordId = signal<number | null>(null);

  readonly isCreateMode = computed(() => this.recordId() === null);
  readonly titleKey = computed(() =>
    this.isCreateMode() ? 'navigationMenus.form.createTitle' : 'navigationMenus.form.editTitle',
  );

  readonly translatableLocales = translatedComputed<readonly TranslatableLocale[]>(() => [
    { code: 'en', label: this.i18n.instant('navigationMenus.detail.locales.en'), dir: 'ltr' },
    { code: 'ar', label: this.i18n.instant('navigationMenus.detail.locales.ar'), dir: 'rtl' },
  ]);

  readonly translatableFields = translatedComputed<readonly TranslatableInputField[]>(() => [
    {
      controlName: 'name',
      label: this.i18n.instant('navigationMenus.columns.name'),
      required: true,
    },
    // Derived from the name server-side when left empty, so never required.
  ]);

  readonly labels = translatedComputed(() => ({
    linkKinds: {
      entity: this.i18n.instant('navigationMenus.linkKinds.entity'),
      external: this.i18n.instant('navigationMenus.linkKinds.external'),
      none: this.i18n.instant('navigationMenus.linkKinds.none'),
    } as Record<NavigationMenuItemLinkKind, string>,
    entityTypes: {
      [NavigationMenuItemLinkType.CMS_PAGE]: this.i18n.instant(
        `navigationMenus.linkTypes.${NavigationMenuItemLinkType.CMS_PAGE}`,
      ),
      [NavigationMenuItemLinkType.PRODUCT]: this.i18n.instant('cmsEditorial.product'),
      [NavigationMenuItemLinkType.CATEGORY]: this.i18n.instant(
        `navigationMenus.linkTypes.${NavigationMenuItemLinkType.CATEGORY}`,
      ),
    } as Record<number, string>,
  }));

  /** Pages and categories both belong to the acting store, so no owner filter. */
  readonly pageSource = (query: { search?: string }) =>
    this.pages.optionsSource({ search: query.search });

  readonly categorySource = this.categories.pickerSource;

  readonly form = this.fb.group({
    location: [
      '',
      [
        Validators.required,
        Validators.maxLength(NAVIGATION_MENU_LOCATION_MAX_LENGTH),
        Validators.pattern(CMS_MACHINE_KEY_PATTERN),
      ],
    ],
    is_active: this.fb.control(false),
    en: this.localeGroup(),
    ar: this.localeGroup(),
    items: this.fb.array<ReturnType<NavigationMenuFormComponent['itemGroup']>>([]),
  });

  get items() {
    return this.form.controls.items;
  }

  private readonly liveForm = toSignal(
    this.form.valueChanges.pipe(map(() => this.form.getRawValue())),
    { initialValue: this.form.getRawValue() },
  );

  readonly liveDraft = computed<CmsPreviewDraft>(() => {
    const form = this.liveForm();
    const location: CmsMenuLocation =
      form.location === 'footer' || form.location === 'mobile' ? form.location : 'header';
    const ids = new Map(form.items.map((item, index) => [item.client_id, index + 1]));
    const variant = (locale: CmsPreviewLocale) => {
      const items = form.items.map((item, index): CmsPreviewMenuItem => {
        const entityUnchanged = item.entity_id === item.preview_entity && item.entity_type === item.preview_type;
        const href = item.link_kind === 'external'
          ? cmsSafeUrl(item.url)
          : item.link_kind === 'entity' && entityUnchanged ? cmsSafeUrl(item.preview_href) : null;
        return {
          id: index + 1,
          parent_id: item.parent_client_id ? ids.get(item.parent_client_id) ?? null : null,
          label: locale === 'ar' ? item.label_ar.trim() || item.label.trim() : item.label.trim(),
          href,
          url: item.link_kind === 'external' ? href : null,
          sort_order: index,
          target: item.target,
          link_type: item.link_kind === 'entity' ? item.entity_type ?? 4 : item.link_kind === 'external' ? 3 : 4,
          is_active: item.is_active ? 1 : 0,
        };
      }).filter((entry) => entry.is_active === 1 && entry.label);
      const childrenOf = (parent: number | null, depth = 0): MenuPreviewNode[] =>
        depth === 3 ? [] : items.filter((child) => child.parent_id === parent).map((child) => ({
          ...child,
          children: childrenOf(child.id, depth + 1),
        }));
      type MenuPreviewNode = CmsPreviewMenuItem & { children: MenuPreviewNode[] };
      return { location, menu: { location, name: form[locale].name, items, tree: childrenOf(null) } };
    };
    return { en: variant('en'), ar: variant('ar') };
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
    void this.router.navigate(['/cms/navigation-menus']);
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
        next: (menu) => {
          if (!menu) {
            this.status.set('not-found');
            return;
          }
          this.patch(menu);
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

  addItem(): void {
    this.items.push(this.itemGroup());
    this.form.markAsDirty();
  }

  removeItem(index: number): void {
    const removed = this.items.at(index).controls.client_id.value;
    this.items.removeAt(index);
    for (const item of this.items.controls) {
      if (item.controls.parent_client_id.value === removed) item.controls.parent_client_id.setValue(null);
    }
    this.form.markAsDirty();
  }

  /** Order is the array order, which is what `sort_order` is submitted from. */
  move(index: number, delta: number): void {
    const target = index + delta;
    if (target < 0 || target >= this.items.length) {
      return;
    }

    const group = this.items.at(index);
    this.items.removeAt(index);
    this.items.insert(target, group);
    this.form.markAsDirty();
  }

  parentsFor(index: number) {
    return this.items.controls
      .filter((group, itemIndex) => itemIndex !== index && group.controls.id.value !== null)
      .map((group) => ({
        id: group.controls.client_id.value,
        label: group.controls.label.value.trim() || group.controls.client_id.value,
      }));
  }

  submit(): void {
    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    const raw = this.form.getRawValue();
    const payload: NavigationMenuPayload = {
      location: raw.location.trim(),
      ...(this.recordId() !== null ? { revision: this.revision } : {}),
      is_active: (raw.is_active ? 1 : 0) as 0 | 1,
      en: this.localePayload(raw.en),
      ar: this.localePayload(raw.ar),
      // Always sent: the editor shows the whole set, so replacing it with what
      // is on screen is exactly the intent. An empty array clears the menu.
      items: raw.items.map((item, index) => this.itemPayload(item, index)),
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
          void this.router.navigate(['/cms/navigation-menus', savedId]);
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
      name: ['', [Validators.required, Validators.maxLength(NAVIGATION_MENU_LOCATION_MAX_LENGTH)]],
      // Derived from the name server-side when left empty.
    });
  }

  private itemGroup(item?: NavigationMenuItem) {
    const kind: NavigationMenuItemLinkKind = item ? navigationItemLinkKind(item) : 'none';

    return this.fb.group({
      id: this.fb.control<number | null>(item?.id ?? null),
      client_id: this.fb.control(item ? 'saved-' + item.id : 'new-' + ++this.sequence),
      preview_href: this.fb.control<string | null>(item?.href ?? null),
      preview_entity: this.fb.control<number | null>(item?.entity_id ?? null),
      preview_type: this.fb.control<number | null>(item?.entity_type ?? null),
      label_ar: this.fb.control(item?.translations?.['ar']?.label ?? '', Validators.maxLength(NAVIGATION_MENU_ITEM_LABEL_MAX_LENGTH)),
      unavailable: this.fb.control(!!item?.entity_type && (item.target_available === false || item.href === null)),
      label: [
        item?.translations?.['en']?.label ?? item?.label ?? '',
        [Validators.required, Validators.maxLength(NAVIGATION_MENU_ITEM_LABEL_MAX_LENGTH)],
      ],
      /** Form-only: decides which of the three link fields is submitted. */
      link_kind: this.fb.control<NavigationMenuItemLinkKind>(kind),
      entity_type: this.fb.control<number | null>(item?.entity_type ?? null),
      entity_id: this.fb.control<number | null>(item?.entity_id ?? null),
      url: this.fb.control<string>(item?.url ?? '', [
        Validators.maxLength(NAVIGATION_MENU_ITEM_URL_MAX_LENGTH),
      ]),
      parent_client_id: this.fb.control<string | null>(item?.parent_id ? 'saved-' + item.parent_id : null),
      target: this.fb.control<string>(item?.target ?? '_self'),
      is_active: this.fb.control(item ? item.is_active === 1 : true),
    }, {
      validators: (control) => {
        const kind = control.get('link_kind')?.value;
        if (kind === 'entity') {
          const entityType = control.get('entity_type')?.value;
          const entityId = control.get('entity_id')?.value;
          return this.entityTypes.some((type) => type === entityType) && Number(entityId) > 0
            ? null
            : { missingDestination: true };
        }
        if (kind === 'external') {
          const url = String(control.get('url')?.value ?? '').trim();
          return cmsSafeUrl(url) !== null
            ? null
            : { missingDestination: true };
        }
        return null;
      },
    });
  }

  /**
   * Exactly one link shape goes out. `entity_id` is `required_with:entity_type`
   * server-side, and a URL must be a valid absolute one, so the fields the
   * chosen shape does not use are cleared rather than left over from a previous
   * choice.
   */
  private itemPayload(
    raw: {
      id: number | null;
      client_id: string;
      label: string;
      label_ar: string;
      link_kind: NavigationMenuItemLinkKind;
      entity_type: number | null;
      entity_id: number | null;
      url: string;
      parent_client_id: string | null;
      target: string;
      is_active: boolean;
    },
    index: number,
  ): NavigationMenuItemPayload {
    const isEntity = raw.link_kind === 'entity';
    const isExternal = raw.link_kind === 'external';

    return {
      ...(raw.id === null ? {} : { id: raw.id }),
      client_id: raw.client_id,
      label: raw.label.trim(),
      translations: { en: { label: raw.label.trim() }, ...(raw.label_ar.trim() ? { ar: { label: raw.label_ar.trim() } } : {}) },
      entity_type: isEntity ? raw.entity_type : null,
      entity_id: isEntity ? raw.entity_id : null,
      url: isExternal ? raw.url.trim() : null,
      parent_id: raw.parent_client_id?.startsWith('saved-') ? Number(raw.parent_client_id.slice(6)) : null,
      parent_client_id: raw.parent_client_id?.startsWith('new-') ? raw.parent_client_id : null,
      sort_order: index,
      target: raw.target,
      is_active: (raw.is_active ? 1 : 0) as 0 | 1,
    };
  }

  private localePayload(raw: { name: string }): { name: string } {
    return { name: raw.name.trim() };
  }

  private patch(menu: NavigationMenu): void {
    this.revision = menu.revision ?? 0;
    const location = menu.location;
    this.legacyLocation.set(location && !['header', 'footer', 'mobile'].includes(location) ? location : null);
    this.form.patchValue({
      location: menu.location ?? '',
      is_active: menu.is_active === 1,
    });

    for (const locale of LOCALES) {
      const translation: Partial<NavigationMenuTranslation> = cmsTranslation(
        menu.translations,
        locale,
      );
      this.form.controls[locale].patchValue({
        name: translation.name ?? '',
      });
    }

    this.items.clear();
    for (const item of menu.items ?? []) {
      this.items.push(this.itemGroup(item));
    }



    this.form.markAsPristine();
  }
}
