import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { Subscription } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { orderStatusLabels } from '@features/orders/pages/order-views';
import { TenantBranchesApiService } from '@features/tenant-branches/services/tenant-branches-api.service';
import { TENANT_BRANCH_PERMISSIONS } from '@features/tenant-branches/tenant-branches.permissions';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntitySelectComponent, EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { PaginatorComponent } from '@shared/components/paginator/paginator.component';
import { BranchOperationsReportApi, BranchOperationsRow } from './branch-operations-report-api.service';

@Component({
  selector: 'app-branch-operations-report',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ActionButtonComponent,
    AlertComponent,
    EmptyStateComponent,
    EntityCardComponent,
    EntitySelectComponent,
    HasPermissionDirective,
    LoadingBlockComponent,
    PaginatorComponent,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  template: `
    <app-entity-card [title]="'reports.branchOperations.title' | translate" [count]="result()?.pagination?.total ?? null">
      <app-entity-select *appHasPermission="branchPermission" [formControl]="branch" [source]="branchSource"
        [label]="'reports.branchOperations.branch' | translate" />
      @if (error(); as message) {
        <app-alert tone="danger">{{ message | translate }}</app-alert>
        <app-action-button variant="secondary" (clicked)="load()">
          {{ 'actions.retry' | translate }}
        </app-action-button>
      } @else if (loading()) {
        <app-loading-block
          layout="table"
          [columnCount]="5"
          [repeat]="4"
          [label]="'reports.branchOperations.loading' | translate"
        />
      } @else if (result(); as report) {
        @if (report.items.length) {
          <div class="branch-operations__scroll" role="region" tabindex="0"
            [attr.aria-label]="'reports.branchOperations.title' | translate">
            <table class="branch-operations__table" [attr.aria-label]="'reports.branchOperations.title' | translate">
              <thead><tr>
                <th scope="col">{{ 'reports.branchOperations.branch' | translate }}</th>
                <th scope="col">{{ 'reports.branchOperations.status' | translate }}</th>
                <th scope="col">{{ 'reports.branchOperations.orders' | translate }}</th>
                <th scope="col" class="branch-operations__quantity">{{ 'reports.branchOperations.stock' | translate }}</th>
                <th scope="col" class="branch-operations__quantity">{{ 'reports.branchOperations.reserved' | translate }}</th>
              </tr></thead>
              <tbody>
                @for (row of report.items; track row.branch_id) {
                  <tr>
                    <th scope="row">{{ row.name }}</th>
                    <td>{{ row.status_label }}</td>
                    <td>
                      @for (entry of orderCounts(row); track entry[0]) {
                        <div>{{ orderLabels()[entry[0]] ?? entry[0] }} <bdi>{{ entry[1] }}</bdi></div>
                      } @empty { 0 }
                    </td>
                    <td class="branch-operations__quantity"><bdi>{{ row.stock.on_hand }}</bdi></td>
                    <td class="branch-operations__quantity"><bdi>{{ row.stock.reserved }}</bdi></td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <app-paginator [data]="report" [pageSizeOptions]="[15, 25, 50]" (pageChange)="load($event.page, $event.per_page)" />
        } @else {
          <app-empty-state [title]="'reports.branchOperations.empty' | translate" />
        }
      }
    </app-entity-card>
  `,
  styles: `
    .branch-operations__scroll {
      margin-block-start: var(--appSpace4);
      max-inline-size: 100%;
      overflow-x: auto;
    }

    .branch-operations__scroll:focus-visible {
      outline: var(--appFocusRingWidth) solid var(--appFocusRingColor);
      outline-offset: var(--appSpace1);
    }

    .branch-operations__table {
      inline-size: 100%;
      min-inline-size: 36rem;
      border-collapse: collapse;
    }

    th,
    td {
      border-block-end: var(--appHairlineWidth) solid var(--appBorderColor);
      padding: var(--appSpace3);
      text-align: start;
      vertical-align: top;
      overflow-wrap: anywhere;
    }

    th[scope='col'] {
      color: var(--appMutedTextColor);
      font-weight: 500;
      white-space: nowrap;
    }

    th[scope='row'] {
      min-inline-size: 10rem;
    }

    td:nth-child(2) {
      white-space: nowrap;
    }

    .branch-operations__quantity {
      text-align: end;
      font-variant-numeric: tabular-nums;
    }
  `,
})
export class BranchOperationsReportComponent {
  private readonly api = inject(BranchOperationsReportApi);
  private readonly branches = inject(TenantBranchesApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private request?: Subscription;
  readonly branch = new FormControl<number | null>(null);
  readonly branchPermission = TENANT_BRANCH_PERMISSIONS.show;
  readonly branchSource: EntitySelectSource = (query) => this.branches.optionsSource(query);
  readonly result = signal<Paginated<BranchOperationsRow> | null>(null);
  readonly error = signal<string | null>(null);
  readonly loading = signal(false);
  readonly orderLabels = translatedComputed(() => orderStatusLabels(this.i18n));

  constructor() {
    this.branch.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load(1));
    this.load();
  }

  orderCounts(row: BranchOperationsRow): [string, number][] {
    return Object.entries(row.orders_by_status);
  }

  load(page = this.result()?.pagination.current_page ?? 1, perPage = this.result()?.pagination.per_page ?? 15): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.error.set(null);
    this.request = this.api.list(page, perPage, this.branch.value).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        this.result.set(result ?? null);
        this.loading.set(false);
      },
      error: (failure: ApiError) => {
        this.error.set(failure.message || 'errors.generic');
        this.loading.set(false);
      },
    });
  }
}
