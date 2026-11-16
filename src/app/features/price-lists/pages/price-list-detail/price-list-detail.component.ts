import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  computed,
  inject,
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
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, finalize, of, tap } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { PriceList, PriceListItem } from '@domain/models/price-list.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import {
  DetailTabDescriptor,
  DetailTabsComponent,
  DetailTabContentDirective,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { VariantPickerComponent } from '@shared/components/variant-picker/variant-picker.component';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { PRICE_LIST_PERMISSIONS } from '../../price-lists.permissions';
import { PriceListsApiService } from '../../services/price-lists-api.service';
import { activeStatusLabels, validityLabel } from '../price-list-views';

/** The items endpoint pages; one large page keeps the editor a single form. */
const ITEMS_PAGE_SIZE = 200;

type ItemGroup = FormGroup<{
  id: FormControl<number | null>;
  variant_id: FormControl<number | null>;
  originalVariant: FormControl<Pick<
    PriceListItem,
    'variant_id' | 'variant_name' | 'variant_sku' | 'product_id' | 'product_name'
  > | null>;
  price: FormControl<string>;
  min_quantity: FormControl<number>;
}>;

/**
 * A price list and the prices in it.
 *
 * ⚠️ **Saving items is a sync, not a patch.** `syncItems` replaces the list's
 * contents with whatever is sent, so an item removed from this editor is an
 * item deleted. The warning above the table says so, because the alternative is
 * an operator discovering it after the fact.
 *
 * Reading the items is gated on `price_lists.show`; changing them is gated on
 * `price_lists.manage_items`. So the table renders for anyone who can open the
 * page, and the editing controls render for a smaller set.
 */
@Component({
  selector: 'app-price-list-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatMenuModule,
    MatTooltipModule,
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    ActionButtonComponent,
    AlertComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    DetailTabsComponent,
    DetailTabContentDirective,
    EntityCardComponent,
    EntityLinkComponent,
    ErrorStateComponent,
    HasPermissionDirective,
    LoadingBlockComponent,
    StatusChipComponent,
    VariantPickerComponent,
  ],
  templateUrl: './price-list-detail.component.html',
  styleUrl: './price-list-detail.component.scss',
})
export class PriceListDetailComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(PriceListsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirm = createConfirmAction();

  readonly permissionsMap = PRICE_LIST_PERMISSIONS;

  readonly detailTabs: readonly DetailTabDescriptor[] = [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
    { id: 'items', labelKey: 'priceLists.items.title', icon: 'ri-price-tag-3-line' },
  ];

  readonly status = signal<PageStatus>('loading');
  /**
   * A re-read of the list already on screen dims the body; only the first sight
   * of a list swaps it for the loading block. The items tab keeps its own
   * `itemsStatus`, which is a separate call with a separate block.
   */
  readonly refreshing = signal(false);
  readonly loadError = signal('errors.generic');
  readonly priceList = signal<PriceList | null>(null);
  readonly listId = signal<number | null>(null);
  readonly itemsStatus = signal<PageStatus>('loading');
  readonly saving = signal(false);
  readonly itemsError = signal<string | null>(null);

  readonly statusLabels = translatedComputed(() => activeStatusLabels(this.i18n));

  readonly window = computed(() => {
    const list = this.priceList();
    return list ? validityLabel(list, this.i18n, this.locale) : '';
  });

  readonly createdAt = computed(() =>
    formatBackendUtcDateTime(
      this.priceList()?.created_at ?? null,
      this.locale,
      'long',
      this.i18n.instant('priceLists.emptyValue'),
    ),
  );

  readonly itemsForm = this.fb.group({
    items: this.fb.array<ItemGroup>([]),
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.listId.set(id);
      if (id === null) {
        this.status.set('not-found');
        this.refreshing.set(false);
        this.priceList.set(null);
        return;
      }
      this.load(id);
      this.loadItems(id);
    });
  }

  get items() {
    return this.itemsForm.controls.items;
  }

  itemGroup(): ItemGroup {
    return this.fb.group({
      id: this.fb.control<number | null>(null),
      variant_id: this.fb.control<number | null>(null, Validators.required),
      originalVariant: this.fb.control<ItemGroup['controls']['originalVariant']['value']>(null),
      price: ['', [Validators.required, Validators.pattern(/^\d+(\.\d{1,2})?$/)]],
      min_quantity: this.fb.control<number>(1, [Validators.required, Validators.min(1)]),
    });
  }

  addItem(): void {
    this.items.push(this.itemGroup());
    this.itemsForm.markAsDirty();
  }

  /**
   * Removes the row from the editor only. Nothing is deleted server-side until
   * the sync runs, which is why this does not confirm and `deleteOne` does.
   */
  removeItem(index: number): void {
    this.items.removeAt(index);
    this.itemsForm.markAsDirty();
  }

  reload(): void {
    const id = this.listId();
    if (id !== null) {
      this.load(id);
      this.loadItems(id);
    }
  }

  backToList(): void {
    void this.router.navigate(['/price-lists']);
  }

  editLink(): (string | number)[] {
    return ['/price-lists', this.listId() ?? 0, 'edit'];
  }

  /**
   * Deletes one item on its own, through the dedicated route.
   *
   * Kept alongside the sync because it is the only way to remove an item
   * without resubmitting the whole set — useful when the editor holds unsaved
   * changes that should not be pushed yet.
   */
  confirmDeleteItem(row: ItemGroup): void {
    const id = this.listId();
    const itemId = row.controls.id.value;
    // A row that has never been saved has no id to delete; it is removed from
    // the editor instead.
    if (id === null || itemId === null) {
      this.removeItem(this.items.controls.indexOf(row));
      return;
    }

    this.confirm.run(
      {
        title: 'priceLists.items.delete.title',
        body: 'priceLists.items.delete.prompt',
        bodyParams: { variant: `#${row.controls.variant_id.value}` },
        confirmLabel: 'priceLists.items.delete.confirm',
        destructive: true,
      },
      () => this.api.deletePriceListItem(id, itemId),
      {
        success: 'priceLists.items.delete.success',
        onSuccess: () => this.loadItems(id),
      },
    );
  }

  /** Sends the whole set. Anything not in the editor is removed server-side. */
  saveItems(): void {
    const id = this.listId();
    if (id === null || this.saving()) {
      return;
    }

    this.itemsForm.markAllAsTouched();
    if (this.itemsForm.invalid) {
      this.itemsError.set('priceLists.items.errors.invalid');
      return;
    }

    const raw = this.itemsForm.getRawValue();
    if (raw.items.length === 0) {
      // `items` is `required|array|min:1`, so an empty sync is a 422. Clearing
      // a list means deleting its items one by one, which is what the row
      // action is for.
      this.itemsError.set('priceLists.items.errors.empty');
      return;
    }

    this.itemsError.set(null);
    this.saving.set(true);

    this.api
      .syncPriceListItems(
        id,
        {
          items: raw.items.map((item) => ({
            variant_id: item.variant_id as number,
            price: item.price,
            min_quantity: item.min_quantity,
          })),
        },
        formWriteOptions(),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.itemsForm.markAsPristine();
          this.toast.success('priceLists.items.saved');
          this.loadItems(id);
        },
        error: (error: ApiError) => {
          this.saving.set(false);
          this.itemsError.set(error.message || 'errors.generic');
        },
      });
  }

  private load(id: number): void {
    const isRefresh = this.priceList()?.id === id;
    if (isRefresh) {
      this.refreshing.set(true);
    } else {
      this.priceList.set(null);
      this.status.set('loading');
    }

    this.api
      .showPriceList(id)
      .pipe(
        tap((list) => {
          if (!list) {
            this.priceList.set(null);
            this.status.set('not-found');
            return;
          }
          this.priceList.set(list);
          this.status.set('ready');
        }),
        catchError((error: ApiError) => {
          if (error.statusCode === 404) {
            this.priceList.set(null);
            this.status.set('not-found');
            return of(undefined);
          }
          this.loadError.set(error.message || 'errors.generic');
          this.status.set('error');
          return of(undefined);
        }),
        finalize(() => this.refreshing.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  private loadItems(id: number): void {
    this.itemsStatus.set('loading');

    this.api
      .priceListItems(id, { per_page: ITEMS_PAGE_SIZE })
      .pipe(
        tap((page) => {
          this.items.clear();
          for (const item of page?.items ?? []) {
            const group = this.itemGroup();
            group.patchValue({
              id: item.id,
              variant_id: item.variant_id,
              originalVariant: item,
              price: item.price,
              min_quantity: item.min_quantity,
            });
            this.items.push(group);
          }
          this.itemsForm.markAsPristine();
          this.itemsStatus.set('ready');
        }),
        catchError(() => {
          this.itemsStatus.set('error');
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }
}
