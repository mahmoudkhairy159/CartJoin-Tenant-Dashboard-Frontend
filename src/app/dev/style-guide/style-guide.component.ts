import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';

import { ConfirmDialogComponent } from '@shared/components/confirm-dialog/confirm-dialog.component';
import {
  DataTableComponent,
  DataTableColumn,
  DataTableSort,
} from '@shared/components/data-table/data-table.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { SkeletonComponent } from '@shared/components/skeleton/skeleton.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { Paginated } from '@core/models/paginated.model';

interface DemoRow {
  id: number;
  name: string;
  status: 0 | 1;
}

const DEMO_ROWS: readonly DemoRow[] = Array.from({ length: 12 }, (_, index) => ({
  id: index + 1,
  name: `Demo row ${index + 1}`,
  status: index % 3 === 0 ? 0 : 1,
}));

const STATUS_LABELS: Readonly<Record<string | number, string>> = { 0: 'Inactive', 1: 'Active' };

/**
 * Kitchen-sink for the ported Tagus design system — closes the plan's Phase 2
 * exit criterion ("a route that renders every shared component in light, dark
 * and RTL"). Dev-only: the route is gated by `devToolsGuard`, so production
 * builds 404 it. Rows are static and paged locally; real features always page
 * server-side from Paginated<T>.
 */
@Component({
  selector: 'app-style-guide',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    DataTableComponent,
    DataTableCellDirective,
    StatusChipComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    SkeletonComponent,
  ],
  template: `
    <div class="row">
      <div class="col-lg-6 col-md-6">
        <mat-card class="tagus-card">
          <mat-card-header><h5 class="mb-0">Buttons</h5></mat-card-header>
          <mat-card-content>
            <div class="d-flex align-items-center flex-wrap gap-2">
              <button
                mat-flat-button
                class="action-button app-pressable action-button--primary small tagus fw-medium"
              >
                Primary
              </button>
              <button
                mat-flat-button
                class="action-button app-pressable action-button--secondary small gray fw-medium"
              >
                Secondary
              </button>
              <button
                mat-flat-button
                class="action-button app-pressable action-button--primary small tagus"
                (click)="openDialog()"
              >
                Open confirm dialog
              </button>
            </div>
          </mat-card-content>
        </mat-card>
      </div>

      <div class="col-lg-6 col-md-6">
        <mat-card class="tagus-card">
          <mat-card-header><h5 class="mb-0">Status badges</h5></mat-card-header>
          <mat-card-content>
            <div class="d-flex align-items-center flex-wrap gap-2">
              <app-status-chip [value]="1" [labelMap]="statusLabels" />
              <app-status-chip [value]="0" [labelMap]="statusLabels" />
              <app-status-chip [value]="2" [labelMap]="enumLabels" variant="neutral" />
              <app-status-chip [value]="1" [labelMap]="blockedLabels" variant="danger" />
            </div>
          </mat-card-content>
        </mat-card>
      </div>

      <div class="col-lg-12">
        <mat-card class="tagus-card">
          <mat-card-header><h5 class="mb-0">Form fields</h5></mat-card-header>
          <mat-card-content>
            <div class="row">
              <div class="col-lg-6 col-md-6">
                <div class="tagus-form-group">
                  <label class="d-block mb-12 fw-medium gray-color" for="sg-name">Name</label>
                  <mat-form-field appearance="fill">
                    <i class="ri-user-3-line"></i>

                    <input matInput id="sg-name" />
                  </mat-form-field>
                </div>
              </div>
              <div class="col-lg-6 col-md-6">
                <div class="tagus-form-group without-icon">
                  <span class="app-field-label" id="sg-role-label">Role</span>
                  <mat-form-field appearance="fill">
                    <mat-select id="sg-role" aria-labelledby="sg-role-label">
                      <mat-option value="admin">Admin</mat-option>
                      <mat-option value="super">Super Admin</mat-option>
                    </mat-select>
                  </mat-form-field>
                </div>
              </div>
              <div class="col-lg-12">
                <div class="tagus-form-group without-icon">
                  <label class="d-block mb-12 fw-medium gray-color" for="sg-notes">Notes</label>
                  <mat-form-field appearance="fill">
                    <textarea matInput id="sg-notes" rows="3"></textarea>
                  </mat-form-field>
                </div>
              </div>
            </div>
          </mat-card-content>
        </mat-card>
      </div>

      <div class="col-lg-12">
        <app-data-table
          [columns]="columns"
          [data]="page()"
          [sortableColumns]="sortableColumns"
          [sort]="sort()"
          (pageChange)="onPage($event)"
          (sortChange)="onSortChange($event)"
        >
          <h2 appDataTableTitle>Demo table (sortable, server-side-shaped paging)</h2>
          <button
            mat-flat-button
            class="action-button app-pressable action-button--primary small tagus"
            appDataTableActions
          >
            Action
          </button>

          <ng-template appDataTableCell="status" let-row>
            <app-status-chip [value]="row.status" [labelMap]="statusLabels" />
          </ng-template>
        </app-data-table>
      </div>

      <div class="col-lg-4 col-md-6">
        <mat-card class="tagus-card">
          <mat-card-header><h5 class="mb-0">Empty state</h5></mat-card-header>
          <mat-card-content>
            <app-empty-state title="No records" description="Nothing here yet." />
          </mat-card-content>
        </mat-card>
      </div>

      <div class="col-lg-4 col-md-6">
        <mat-card class="tagus-card">
          <mat-card-header><h5 class="mb-0">Error state</h5></mat-card-header>
          <mat-card-content>
            <app-error-state title="Request failed" message="Something went wrong." />
          </mat-card-content>
        </mat-card>
      </div>

      <div class="col-lg-4 col-md-6">
        <mat-card class="tagus-card">
          <mat-card-header><h5 class="mb-0">Skeleton</h5></mat-card-header>
          <mat-card-content>
            <app-skeleton />
          </mat-card-content>
        </mat-card>
      </div>

      <div class="col-lg-12">
        <mat-card class="tagus-card">
          <mat-card-header><h5 class="mb-0">Typography</h5></mat-card-header>
          <mat-card-content>
            <h1>Heading 1</h1>
            <h2>Heading 2</h2>
            <h3>Heading 3</h3>
            <h4>Heading 4</h4>
          </mat-card-content>
        </mat-card>
      </div>
    </div>
  `,
  styles: `
    .gap-2 {
      gap: 10px;
    }
  `,
})
export class StyleGuideComponent {
  private readonly dialog = inject(MatDialog);

  readonly statusLabels = STATUS_LABELS;
  readonly enumLabels: Readonly<Record<string | number, string>> = { 2: 'Pending review' };
  readonly blockedLabels: Readonly<Record<string | number, string>> = { 1: 'Blocked' };

  readonly columns: readonly DataTableColumn<DemoRow>[] = [
    { key: 'id', header: 'ID' },
    { key: 'name', header: 'Name' },
    { key: 'status', header: 'Status' },
  ];

  readonly sortableColumns: readonly string[] = ['id', 'name'];

  readonly page = signal<Paginated<DemoRow> | null>(null);
  readonly sort = signal<DataTableSort | null>({ field: 'id', direction: 'asc' });

  private readonly currentPage = signal(1);
  private readonly perPage = signal(10);

  readonly sortedRows = computed(() => {
    const sort = this.sort();
    const rows = [...DEMO_ROWS];

    if (!sort) {
      return rows;
    }

    return rows.sort((left, right) => {
      const direction = sort.direction === 'asc' ? 1 : -1;
      const leftValue = left[sort.field as keyof DemoRow];
      const rightValue = right[sort.field as keyof DemoRow];

      if (typeof leftValue === 'number' && typeof rightValue === 'number') {
        return (leftValue - rightValue) * direction;
      }

      return String(leftValue).localeCompare(String(rightValue)) * direction;
    });
  });

  constructor() {
    this.render();
  }

  onPage(event: { page: number; per_page: number }): void {
    this.currentPage.set(event.page);
    this.perPage.set(event.per_page);
    this.render();
  }

  onSortChange(sort: DataTableSort | null): void {
    this.sort.set(sort);
    this.currentPage.set(1);
    this.render();
  }

  openDialog(): void {
    this.dialog.open(ConfirmDialogComponent, {
      data: {
        title: 'Style guide dialog',
        body: 'Confirm dialogs use Tagus create-dialog-box chrome.',
        destructive: true,
      },
    });
  }

  private render(): void {
    const perPage = this.perPage();
    const current = this.currentPage();
    const items = this.sortedRows().slice((current - 1) * perPage, current * perPage);

    this.page.set({
      items,
      pagination: {
        total: DEMO_ROWS.length,
        per_page: perPage,
        current_page: current,
        last_page: Math.max(1, Math.ceil(DEMO_ROWS.length / perPage)),
        from: items.length ? (current - 1) * perPage + 1 : null,
        to: items.length ? (current - 1) * perPage + items.length : null,
      },
    });
  }
}
