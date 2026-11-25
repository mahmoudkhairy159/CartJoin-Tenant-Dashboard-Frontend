import { MoneyPipe } from '@shared/pipes/money.pipe';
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
import { EMPTY, Subscription, catchError, finalize, of, tap } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { ToastService } from '@core/notifications/toast.service';
import { PriceList, PriceListAudience, PriceListItem } from '@domain/models/price-list.model';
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
import { PaginatorComponent, PaginatorPageEvent } from '@shared/components/paginator/paginator.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { VariantPickerComponent } from '@shared/components/variant-picker/variant-picker.component';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { PRICE_LIST_PERMISSIONS } from '../../price-lists.permissions';
import { PriceListsApiService } from '../../services/price-lists-api.service';
import {
  audienceLabel,
  effectiveState,
  effectiveStatusLabels,
  effectiveStatusVariant,
  priorityLabel,
  validityLabel,
} from '../price-list-views';

const DEFAULT_ITEMS_QUERY: PaginatorPageEvent = { page: 1, per_page: 25 };
const MAX_ITEMS_PER_WRITE = 200;

type ItemGroup = FormGroup<{
  persisted: FormControl<PriceListItem | null>;
  variant_id: FormControl<number | null>;
  price: FormControl<string>;
  min_quantity: FormControl<number>;
}>;

@Component({
  selector: 'app-price-list-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MoneyPipe,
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
    PaginatorComponent,
    StatusChipComponent,
    VariantPickerComponent,
  ],
  templateUrl: './price-list-detail.component.html',
  styleUrl: './price-list-detail.component.scss',
})
export class PriceListDetailComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(PriceListsApiService);
  private readonly session = inject(SessionStore);
  private readonly permission = inject(PermissionService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirm = createConfirmAction();
  private itemsQuery = DEFAULT_ITEMS_QUERY;
  private headerRequest?: Subscription;
  private itemsRequest?: Subscription;
  private readonly itemsRevision = signal<number | null>(null);

  readonly permissionsMap = PRICE_LIST_PERMISSIONS;
  readonly audience = PriceListAudience;
  readonly effectiveState = effectiveState;
  readonly effectiveStatusVariant = effectiveStatusVariant;

  readonly detailTabs = computed<readonly DetailTabDescriptor[]>(() => [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
    {
      id: 'items',
      labelKey: this.priceList()?.versioned ? 'priceLists.versions.currentPrices' : 'priceLists.items.title',
      icon: 'ri-price-tag-3-line',
    },
  ]);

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
  readonly itemsPage = signal<Paginated<PriceListItem> | null>(null);
  readonly saving = signal(false);
  readonly itemsError = signal<string | null>(null);
  readonly itemRowErrors = signal<ReadonlyMap<ItemGroup, string>>(new Map());
  readonly conflict = signal(false);
  readonly statusLabels = translatedComputed(() => effectiveStatusLabels(this.i18n));
  readonly canManageItems = computed(() =>
    !this.priceList()?.versioned &&
      this.permission.has(this.session.tenantAdmin()?.role, this.permissionsMap.manageItems),
  );
  private readonly headerRevision = computed(() => {
    const list = this.priceList();
    return list && list.id === this.listId() && Number.isSafeInteger(list.revision)
      ? list.revision
      : null;
  });
  readonly revisionMismatch = computed(() => {
    const header = this.headerRevision();
    const items = this.itemsRevision();
    return header !== null && items !== null && header !== items;
  });
  readonly canEditItems = computed(
    () =>
      this.canManageItems() &&
      this.status() === 'ready' &&
      this.itemsStatus() === 'ready' &&
      this.headerRevision() !== null &&
      this.headerRevision() === this.itemsRevision() &&
      !this.refreshing() &&
      !this.saving() &&
      !this.conflict(),
  );
  readonly pageSizeOptions = [10, 25, 50, 100] as const;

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
      this.headerRequest?.unsubscribe();
      this.listId.set(id);
      this.itemsRequest?.unsubscribe();
      this.items.clear();
      this.itemsForm.markAsPristine();
      this.itemsPage.set(null);
      this.itemsRevision.set(null);
      this.conflict.set(false);
      this.itemsQuery = DEFAULT_ITEMS_QUERY;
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

  hasUnsavedChanges(): boolean {
    return this.itemsForm.dirty;
  }

  audienceLabel(list: PriceList): string {
    return audienceLabel(list, this.i18n);
  }

  priorityLabel(list: PriceList): string {
    return priorityLabel(list, this.i18n);
  }

  itemGroup(): ItemGroup {
    return this.fb.group({
      persisted: this.fb.control<PriceListItem | null>(null),
      variant_id: this.fb.control<number | null>(null, Validators.required),
      price: ['', [Validators.required, Validators.pattern(/^\d{1,8}(\.\d{1,2})?$/)]],
      min_quantity: this.fb.control(1, [
        Validators.required,
        Validators.min(1),
        Validators.max(4294967295),
        Validators.pattern(/^\d+$/),
      ]),
    });
  }

  addItem(): void {
    if (!this.canEditItems() || this.items.length >= MAX_ITEMS_PER_WRITE) return;
    this.items.push(this.itemGroup());
    this.itemsForm.markAsDirty();
  }

  removeDraftItem(row: ItemGroup): void {
    if (!this.canEditItems() || row.controls.persisted.value !== null) return;
    this.removeRow(row);
  }

  reload(): void {
    const id = this.listId();
    if (id !== null) {
      this.load(id);
      if (!this.hasUnsavedChanges()) this.loadItems(id);
    }
  }

  discardEdits(): void {
    const id = this.listId();
    if (id !== null && !this.saving()) {
      this.load(id);
      this.loadItems(id);
    }
  }

  changeItemsPage(query: PaginatorPageEvent): void {
    const id = this.listId();
    if (id !== null && !this.hasUnsavedChanges() && !this.saving()) this.loadItems(id, query);
  }

  backToList(): void {
    void this.router.navigate(['/price-lists']);
  }

  editLink(): (string | number)[] {
    return ['/price-lists', this.listId() ?? 0, 'edit'];
  }

  confirmDeleteItem(row: ItemGroup): void {
    const id = this.listId();
    const item = row.controls.persisted.value;
    const revision = this.itemsRevision();
    if (id === null || item === null || revision === null || !this.canEditItems()) return;

    this.confirm.run(
      {
        title: 'priceLists.items.delete.title',
        body: 'priceLists.items.delete.prompt',
        bodyParams: { variant: item.variant_sku || item.variant_name || `#${item.variant_id}` },
        confirmLabel: 'priceLists.items.delete.confirm',
        destructive: true,
      },
      () => {
        if (id !== this.listId() || revision !== this.itemsRevision() || !this.canEditItems()) {
          if (id === this.listId()) this.conflict.set(true);
          return EMPTY;
        }
        this.beginItemWrite();
        return this.api
          .deletePriceListItem(id, item.id, revision, formWriteOptions())
          .pipe(finalize(() => this.finishItemWrite()));
      },
      {
        success: 'priceLists.items.delete.success',
        onSuccess: (result) => {
          if (id !== this.listId()) return;
          this.removeRow(row);
          this.applyItemMutationRevision(revision, result?.revision);
          if (!this.hasUnsavedChanges()) this.loadItems(id);
          this.load(id);
        },
        onError: (error) => {
          if (id === this.listId()) this.showItemWriteError(error);
          return true;
        },
      },
    );
  }

  saveItems(): void {
    const id = this.listId();
    const revision = this.itemsRevision();
    if (id === null || revision === null || !this.canEditItems()) {
      return;
    }

    this.itemsForm.markAllAsTouched();
    if (this.itemsForm.invalid) {
      this.itemsError.set('priceLists.items.errors.invalid');
      return;
    }

    const changes = this.items.controls.filter((row) => this.hasItemChanges(row));
    if (changes.length === 0) {
      this.itemsForm.markAsPristine();
      return;
    }

    const items = changes.map((row) => {
      const item = row.getRawValue();
      return {
        variant_id: item.persisted?.variant_id ?? item.variant_id!,
        price: item.price,
        min_quantity: item.min_quantity,
        ...(!item.persisted ? { create_only: true as const } : {}),
      };
    });

    this.beginItemWrite();
    this.api
      .syncPriceListItems(id, { items, expected_revision: revision }, formWriteOptions())
      .pipe(
        finalize(() => this.finishItemWrite()),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (result) => {
          if (id !== this.listId()) return;
          this.applyItemMutationRevision(revision, result?.revision);
          this.itemsForm.markAsPristine();
          this.toast.success('priceLists.items.saved');
          this.loadItems(id);
          this.load(id);
        },
        error: (error: ApiError) => {
          if (id === this.listId()) this.showItemWriteError(error, changes);
        },
      });
  }

  private removeRow(row: ItemGroup): void {
    const index = this.items.controls.indexOf(row);
    if (index >= 0) this.items.removeAt(index);
    if (!this.items.controls.some((item) => this.hasItemChanges(item))) {
      this.itemsForm.markAsPristine();
    }
  }

  private applyItemMutationRevision(expected: number, revision: number | undefined): void {
    if (revision !== expected + 1) {
      this.itemsRevision.set(null);
      this.conflict.set(true);
      return;
    }

    this.itemsRevision.set(revision);
    const list = this.priceList();
    if (list?.revision === expected) {
      this.priceList.set({ ...list, revision });
    }
  }

  private hasItemChanges(row: ItemGroup): boolean {
    const item = row.getRawValue();
    return item.persisted === null ||
      normalizedPrice(item.price) !== normalizedPrice(item.persisted.price ?? '') ||
      item.min_quantity !== item.persisted.min_quantity;
  }

  private beginItemWrite(): void {
    this.itemsError.set(null);
    this.itemRowErrors.set(new Map());
    this.saving.set(true);
    this.itemsForm.disable({ emitEvent: false });
  }

  private finishItemWrite(): void {
    this.itemsForm.enable({ emitEvent: false });
    this.saving.set(false);
  }

  private showItemWriteError(error: ApiError, submitted: readonly ItemGroup[] = []): void {
    if (error.statusCode === 409) {
      this.conflict.set(true);
      return;
    }
    const errors = new Map<ItemGroup, string>();
    for (const [key, messages] of Object.entries(error.errors ?? {})) {
      const match = /^items\.(\d+)\./.exec(key);
      const row = match ? submitted[Number(match[1])] : undefined;
      if (row && messages[0] && !errors.has(row)) errors.set(row, messages[0]);
    }
    this.itemRowErrors.set(errors);
    this.itemsError.set(error.message || 'errors.generic');
  }

  private load(id: number): void {
    this.headerRequest?.unsubscribe();
    const isRefresh = this.priceList()?.id === id;
    if (isRefresh) {
      this.refreshing.set(true);
    } else {
      this.priceList.set(null);
      this.status.set('loading');
    }

    this.headerRequest = this.api
      .showPriceList(id)
      .pipe(
        tap((list) => {
          if (id !== this.listId()) return;
          if (!list) {
            this.priceList.set(null);
            this.status.set('not-found');
            return;
          }
          const current = this.headerRevision();
          if (current !== null && list.revision < current) return;
          this.priceList.set(list);
          this.status.set('ready');
        }),
        catchError((error: ApiError) => {
          if (id !== this.listId()) return of(undefined);
          if (error.statusCode === 404) {
            this.priceList.set(null);
            this.status.set('not-found');
            return of(undefined);
          }
          this.loadError.set(error.message || 'errors.generic');
          this.status.set('error');
          return of(undefined);
        }),
        finalize(() => {
          if (id === this.listId()) this.refreshing.set(false);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  private loadItems(id: number, query = this.itemsQuery): void {
    this.itemsRequest?.unsubscribe();
    this.itemsQuery = query;
    this.itemsStatus.set('loading');

    this.itemsRequest = this.api
      .priceListItems(id, query)
      .pipe(
        tap((snapshot) => {
          if (!snapshot || !Number.isSafeInteger(snapshot.revision)) {
            this.showItemsLoadError();
            return;
          }
          const lastPage = Math.max(1, snapshot.page.pagination.last_page);
          if (query.page > lastPage) {
            this.loadItems(id, { ...query, page: lastPage });
            return;
          }

          this.items.clear();
          for (const item of snapshot.page.items) {
            const group = this.itemGroup();
            group.patchValue({
              persisted: item,
              variant_id: item.variant_id,
              price: item.price ?? '',
              min_quantity: item.min_quantity,
            });
            this.items.push(group);
          }
          this.itemsForm.markAsPristine();
          this.itemsPage.set(snapshot.page);
          this.itemsRevision.set(snapshot.revision);
          this.itemsError.set(null);
          this.itemRowErrors.set(new Map());
          this.conflict.set(false);
          this.itemsStatus.set('ready');
        }),
        catchError((error: ApiError) => {
          this.showItemsLoadError(error.message);
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  private showItemsLoadError(message = 'errors.generic'): void {
    this.itemsRevision.set(null);
    this.itemsError.set(message);
    this.itemsStatus.set(this.itemsPage() ? 'ready' : 'error');
  }
}

function normalizedPrice(value: string): string {
  const [whole = '', fraction = ''] = value.split('.');
  return `${whole.replace(/^0+(?=\d)/, '')}.${fraction.padEnd(2, '0')}`;
}
