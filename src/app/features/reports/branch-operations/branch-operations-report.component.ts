import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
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
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntitySelectComponent, EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { PaginatorComponent } from '@shared/components/paginator/paginator.component';
import { BranchOperationsReportApi, BranchOperationsRow } from './branch-operations-report-api.service';

@Component({
  selector: 'app-branch-operations-report',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EntityCardComponent, EntitySelectComponent, HasPermissionDirective, MatButtonModule, PaginatorComponent,
    ReactiveFormsModule, TranslatePipe],
  template: `
    <app-entity-card [title]="'reports.branchOperations.title' | translate" [count]="result()?.pagination?.total ?? null">
      <app-entity-select *appHasPermission="branchPermission" [formControl]="branch" [source]="branchSource"
        [label]="'reports.branchOperations.branch' | translate" />
      @if (error(); as message) {
        <p role="alert">{{ message | translate }}</p>
        <button mat-button type="button" (click)="load()">{{ 'actions.retry' | translate }}</button>
      } @else if (loading()) {
        <p role="status">{{ 'reports.branchOperations.loading' | translate }}</p>
      } @else if (result(); as report) {
        @if (report.items.length) {
          <div class="table-responsive">
            <table class="table">
              <thead><tr>
                <th scope="col">{{ 'reports.branchOperations.branch' | translate }}</th>
                <th scope="col">{{ 'reports.branchOperations.status' | translate }}</th>
                <th scope="col">{{ 'reports.branchOperations.orders' | translate }}</th>
                <th scope="col">{{ 'reports.branchOperations.stock' | translate }}</th>
                <th scope="col">{{ 'reports.branchOperations.reserved' | translate }}</th>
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
                    <td><bdi>{{ row.stock.on_hand }}</bdi></td>
                    <td><bdi>{{ row.stock.reserved }}</bdi></td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <app-paginator [data]="report" [pageSizeOptions]="[15, 25, 50]" (pageChange)="load($event.page, $event.per_page)" />
        } @else {
          <p>{{ 'reports.branchOperations.empty' | translate }}</p>
        }
      }
    </app-entity-card>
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
