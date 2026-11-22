import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { ApiError } from '@core/models/api-error.model';
import { PlanActionStatusComponent, TenantFeatureAccessStore, planErrorKey } from '@core/authorization/tenant-feature-access.store';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { numericRouteId } from '@shared/utils/route-params';
import { ProductsApiService, ProductImportProgress } from '../../services/products-api.service';

@Component({
  selector: 'app-product-import',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, RouterLink, EntityCardComponent, ActionButtonComponent, PlanActionStatusComponent],
  template: `
    <app-entity-card [title]="'productImport.title' | translate">
      <app-action-button entityCardActions variant="secondary" routerLink="/products">{{
        'products.actions.backToList' | translate
      }}</app-action-button>
      <p>{{ 'productImport.intro' | translate }}</p>
      @if (error()) {
        <div role="alert" class="import-alert">
          <p>{{ error() | translate }}</p>
          @for (message of validation(); track $index) {
            <p>{{ message }}</p>
          }
        </div>
      }
      @if (!viewing()) {
        <app-plan-action-status action="tenant.catalog.import" />
        <p>{{ 'productImport.rules' | translate }}</p>
        <p>{{ 'productImport.preserve' | translate }}</p>
        <label for="product-import-file">{{ 'productImport.file' | translate }}</label>
        <input
          id="product-import-file"
          type="file"
          accept=".csv,.xls,.xlsx"
          [disabled]="busy()"
          (change)="selectFile($event)"
        />
        <app-action-button [disabled]="busy() || !file() || !!access.reason('tenant.catalog.import')" [loading]="busy()" (clicked)="start()">{{
          'productImport.start' | translate
        }}</app-action-button>
      } @else if (id()) {
        <p>
          <bdi>{{ 'productImport.reference' | translate: { id: id() } }}</bdi>
        </p>
        <div class="import-actions">
          <app-action-button variant="secondary" [disabled]="busy()" (clicked)="refresh()">{{
            'productImport.refresh' | translate
          }}</app-action-button>
          <app-action-button variant="secondary" routerLink="/products/import">{{
            'productImport.new' | translate
          }}</app-action-button>
        </div>
        @if (progress(); as result) {
          <h6>{{ statusKey(result) | translate }}</h6>
          <p>
            {{
              'productImport.processed'
                | translate: { rows: result.processed_rows, corrections: result.error_count }
            }}
          </p>
          @if (result.status === 'queued' || result.status === 'processing') {
            <p role="status">{{ 'productImport.pending' | translate }}</p>
          }
          @if (result.status === 'failed') {
            <p role="alert" class="import-alert">{{ 'productImport.failedHint' | translate }}</p>
          }
          @if (result.errors.length) {
            <p>{{ 'productImport.limit' | translate }}</p>
            <div class="import-table" role="region" tabindex="0" [attr.aria-label]="'productImport.title' | translate">
              <table [attr.aria-label]="'productImport.title' | translate">
                <thead>
                  <tr>
                    <th scope="col">{{ 'productImport.row' | translate }}</th>
                    <th scope="col">{{ 'productImport.field' | translate }}</th>
                    <th scope="col">{{ 'productImport.correction' | translate }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (item of result.errors; track $index) {
                    <tr>
                      <td>{{ item.row_number }}</td>
                      <td>
                        <bdi dir="ltr">{{ item.field }}</bdi>
                      </td>
                      <td><bdi>{{ item.message }}</bdi></td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        }
      }
    </app-entity-card>
  `,
  styles: `
    label {
      display: block;
      margin-block: 24px 8px;
      font-weight: 600;
    }
    input {
      display: block;
      margin-block-end: 24px;
      max-width: 100%;
    }
    .import-actions {
      display: flex;
      gap: 12px;
      flex-wrap: wrap;
      margin-block: 20px;
    }
    .import-alert {
      padding: 16px;
      border-inline-start: 3px solid var(--appNegativeColor);
      background: var(--appHoverSurfaceColor);
      overflow-wrap: anywhere;
    }
    .import-table {
      max-inline-size: 100%;
      overflow-x: auto;
    }
    .import-table:focus-visible {
      outline: var(--appFocusRingWidth) solid var(--appFocusRingColor);
      outline-offset: var(--appSpace1);
    }
    table {
      inline-size: 100%;
      min-inline-size: 34rem;
      border-collapse: collapse;
    }
    th,
    td {
      padding: var(--appSpace3);
      border-block-end: var(--appHairlineWidth) solid var(--appBorderColor);
      text-align: start;
      vertical-align: top;
    }
    th {
      color: var(--appMutedTextColor);
      font-weight: 500;
      white-space: nowrap;
    }
    td:nth-child(2) {
      white-space: nowrap;
    }
    td:last-child {
      overflow-wrap: anywhere;
    }
  `,
})
export class ProductImportComponent {
  readonly access = inject(TenantFeatureAccessStore);
  private readonly api = inject(ProductsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  readonly id = signal<number | null>(null);
  readonly viewing = signal(false);
  readonly file = signal<File | null>(null);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly validation = signal<string[]>([]);
  readonly progress = signal<ProductImportProgress | null>(null);
  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.viewing.set(params.has('id'));
      this.id.set(numericRouteId(params.get('id')));
      this.busy.set(false);
      this.progress.set(null);
      this.error.set('');
      if (params.has('id') && this.id() === null) this.error.set('productImport.notFound');
      else if (this.id()) this.refresh();
    });
  }
  selectFile(event: Event): void {
    this.file.set((event.target as HTMLInputElement).files?.item(0) ?? null);
  }
  hasUnsavedChanges(): boolean {
    return !this.viewing() && this.file() !== null;
  }
  start(): void {
    const file = this.file();
    if (!file || this.busy() || this.access.reason('tenant.catalog.import')) return;
    this.busy.set(true);
    this.error.set('');
    this.validation.set([]);
    this.api
      .import(file)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.busy.set(false);
          if (result?.import_id) {
            this.file.set(null);
            void this.router.navigate(['/products/imports', result.import_id]);
          } else this.error.set('errors.generic');
        },
        error: (error: ApiError) => this.failed({ ...error, message: planErrorKey(error) ?? error.message }),
      });
  }
  refresh(): void {
    const id = this.id();
    if (!id || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.api
      .importProgress(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (progress) => {
          if (id === this.id()) {
            this.progress.set(progress ?? null);
            this.busy.set(false);
          }
        },
        error: (error: ApiError) => {
          if (id === this.id()) this.failed(error);
        },
      });
  }
  statusKey(result: ProductImportProgress): string {
    if (result.status === 'completed')
      return result.error_count
        ? 'productImport.completedWithCorrections'
        : 'productImport.completed';
    return result.status === 'failed' ? 'productImport.failed' : 'productImport.processing';
  }
  private failed(error: ApiError): void {
    this.busy.set(false);
    this.error.set(
      error.statusCode === 404 ? 'productImport.notFound' : error.message || 'errors.generic',
    );
    this.validation.set(Object.values(error.errors ?? {}).flat());
  }
}
