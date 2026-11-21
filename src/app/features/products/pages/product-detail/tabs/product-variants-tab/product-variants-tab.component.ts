import { dashboardLanguageChanges } from '@core/i18n/dashboard-language-changes';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, of, tap, type Subscription } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ProductVariant } from '@domain/models/product-variant.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
} from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ATTRIBUTE_PERMISSIONS, PRODUCT_PERMISSIONS } from '../../../../products.permissions';
import { ProductsApiService } from '../../../../services/products-api.service';
import {
  GenerateVariantsDialogComponent,
  GenerateVariantsDialogData,
} from './generate-variants-dialog.component';

/**
 * A product's variants.
 *
 * Nothing like this exists on the platform-admin surface — the variant routes
 * are tenant-only, which makes sense: a store defines the shapes its own
 * products come in.
 *
 * Two things to know about the data:
 *
 * - **Prices arrive as numbers, not strings.** `ProductVariantResource` casts
 *   every price with `(float)`, unlike the rest of the API. They are rendered
 *   as received and never summed here.
 * - **Generation is a cartesian product.** `generate` takes a matrix of
 *   attribute-value ids and creates a variant per combination, so a
 *   3 × 4 matrix is twelve variants. The generator lives in its own dialog;
 *   this tab shows the result and allows removing one.
 */
@Component({
  selector: 'app-product-variants-tab',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    HasPermissionDirective,
    ActionButtonComponent,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  template: `
    @if (status() === 'loading') {
      <app-loading-block layout="table" [columnCount]="(columns()).length" [label]="'products.variants.loading' | translate" />
    } @else if (status() === 'error') {
      <app-error-state
        data-testid="product-variants-error"
        [title]="'products.variants.error.title' | translate"
        [message]="errorMessage() | translate"
        [retryLabel]="'actions.retry' | translate"
        (retry)="reload()"
      />
    } @else if (variants().length === 0) {
      <app-empty-state
        data-testid="product-variants-empty"
        icon="ri-shapes-line"
        [title]="'products.variants.empty.title' | translate"
        [description]="'products.variants.empty.description' | translate"
        [actionLabel]="
          canGenerate() ? ('products.variants.generate.action' | translate) : null
        "
        (action)="openGenerateDialog()"
      />
    } @else {
      @if (canGenerate()) {
        <div class="product-variants-tab__toolbar">
          <app-action-button
            variant="secondary"
            icon="ri-shapes-line"
            testId="generate-product-variants"
            (clicked)="openGenerateDialog()"
          >
            {{ 'products.variants.generate.action' | translate }}
          </app-action-button>
        </div>
      }

      <app-data-table
        data-testid="product-variants-table"
        [columns]="columns()"
        [rows]="variants()"
        [tableLabel]="'products.variants.title' | translate"
      >
        <ng-template appDataTableCell="sku" let-variant>
          <bdi dir="ltr">{{ variant.sku ?? ('products.emptyValue' | translate) }}</bdi>
        </ng-template>

        <ng-template appDataTableCell="attributes" let-variant>
          <bdi dir="auto">{{ attributeSummary(variant) }}</bdi>
        </ng-template>

        <!-- Rendered as received; a float is not re-formatted here. -->
        <ng-template appDataTableCell="price" let-variant>
          <bdi dir="ltr">{{ variant.price }}</bdi>
        </ng-template>

        <ng-template appDataTableCell="status" let-variant>
          <app-status-chip [value]="variant.is_active ? 1 : 0" [labelMap]="statusLabels()" />
        </ng-template>

        <ng-template appDataTableCell="actions" let-variant>
          <app-action-button
            *appHasPermission="permissions.update"
            variant="secondary"
            icon="ri-delete-bin-line"
            [testId]="'delete-product-variant-' + variant.id"
            [ariaLabel]="
              'products.variants.actions.deleteOne' | translate: { sku: variant.sku ?? variant.id }
            "
            (clicked)="confirmDelete(variant)"
          />
        </ng-template>
      </app-data-table>
    }
  `,
  styles: `
    .product-variants-tab__toolbar {
      display: flex;
      justify-content: flex-end;
      margin-bottom: 15px;
    }
  `,
})
export class ProductVariantsTabComponent {
  private readonly api = inject(ProductsApiService);
  private readonly destroyRef = inject(DestroyRef);
  private variantsRead?: Subscription;
  private readonly dialog = inject(MatDialog);
  private readonly permissionService = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly i18n = inject(I18nService);
  private readonly confirm = createConfirmAction();

  readonly productId = input.required<number>();
  readonly statusLabels = input.required<Readonly<Record<number, string>>>();

  readonly permissions = PRODUCT_PERMISSIONS;
  readonly attributePermissions = ATTRIBUTE_PERMISSIONS;
  readonly status = signal<'loading' | 'ready' | 'error'>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly variants = signal<readonly ProductVariant[]>([]);

  readonly count = computed(() => this.variants().length);

  readonly columns = translatedComputed<readonly DataTableColumn<ProductVariant>[]>(() => [
    { key: 'id', header: this.i18n.instant('table.columns.id'), align: 'end' },
    { key: 'sku', header: this.i18n.instant('products.variants.columns.sku') },
    { key: 'attributes', header: this.i18n.instant('products.variants.columns.attributes') },
    {
      key: 'price',
      header: this.i18n.instant('products.variants.columns.price'),
      align: 'end',
    },
    { key: 'status', header: this.i18n.instant('products.variants.columns.status') },
    {
      key: 'actions',
      header: this.i18n.instant('products.variants.columns.actions'),
      align: 'end',
    },
  ]);

  /**
   * Generating needs both `catalog.products.update` (the generate endpoint's
   * own gate) and `catalog.attributes.manage` (to read the attribute catalog
   * the picker is built from) — an operator missing either could open a dialog
   * that can only 403.
   */
  readonly canGenerate = computed(() => {
    const role = this.session.tenantAdmin()?.role;
    return (
      this.permissionService.has(role, this.permissions.update) &&
      this.permissionService.has(role, this.attributePermissions.manage)
    );
  });

  constructor() {
    dashboardLanguageChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.reload());

    // The tab is lazy, but the parent id can still change underneath it when the
    // operator navigates between products without leaving the detail route.
    effect(() => {
      const id = this.productId();
      if (id) {
        this.load(id);
      }
    });
  }

  reload(): void {
    this.load(this.productId());
  }

  openGenerateDialog(): void {
    this.dialog
      .open<GenerateVariantsDialogComponent, GenerateVariantsDialogData, ProductVariant[]>(
        GenerateVariantsDialogComponent,
        { data: { productId: this.productId() } },
      )
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((generated) => {
        if (generated && generated.length > 0) {
          this.reload();
        }
      });
  }

  /** "Colour: Red / Size: M" — the combination this variant stands for. */
  attributeSummary(variant: ProductVariant): string {
    const values = variant.attribute_values ?? [];
    if (values.length === 0) {
      return '—';
    }
    return values
      .map((value) => {
        const label = value.label ?? value.value ?? `#${value.id}`;
        return value.attribute?.name ? `${value.attribute.name}: ${label}` : label;
      })
      .join(' / ');
  }

  confirmDelete(variant: ProductVariant): void {
    this.confirm.run(
      {
        title: 'products.variants.delete.title',
        body: 'products.variants.delete.prompt',
        bodyParams: { sku: variant.sku ?? String(variant.id) },
        confirmLabel: 'products.variants.actions.delete',
        destructive: true,
      },
      () => this.api.destroyVariant(this.productId(), variant.id),
      { success: 'products.variants.delete.success', onSuccess: () => this.reload() },
    );
  }

  private load(productId: number): void {
    this.variantsRead?.unsubscribe();
    this.status.set('loading');

    this.variantsRead = this.api
      .variants(productId)
      .pipe(
        tap((variants) => {
          this.variants.set(variants ?? []);
          this.status.set('ready');
        }),
        catchError((error: ApiError) => {
          this.errorMessage.set(error.message || 'errors.generic');
          this.status.set('error');
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }
}
