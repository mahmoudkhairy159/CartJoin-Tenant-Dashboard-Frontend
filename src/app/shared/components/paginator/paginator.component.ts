import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';

import { Paginated } from '@core/models/paginated.model';

export interface PaginatorPageEvent {
  page: number;
  per_page: number;
}

/**
 * The server-side pager every list screen shares, extracted from
 * `DataTableComponent` so non-table layouts (the colours swatch grid, and any
 * future card/tile list) get the same chrome — page-size selector, first/last
 * buttons, Material's localized range label and its `aria` wiring — instead of
 * hand-rolling prev/next buttons that drift from the tables beside them.
 *
 * It emits 1-based page numbers because that is what the backend's
 * `pagination.current_page` uses; `mat-paginator` is 0-based internally.
 */
@Component({
  selector: 'app-paginator',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatPaginatorModule],
  template: `
    @if (data(); as page) {
      <mat-paginator
        [length]="page.pagination.total"
        [pageIndex]="page.pagination.current_page - 1"
        [pageSize]="page.pagination.per_page"
        [pageSizeOptions]="pageSizeOptions()"
        showFirstLastButtons
        (page)="onPage($event)"
      />
    }
  `,
  styles: `
    :host {
      display: block;
    }
  `,
})
export class PaginatorComponent<T> {
  readonly data = input<Paginated<T> | null>(null);
  readonly pageSizeOptions = input<readonly number[]>([10, 25, 50]);
  readonly pageChange = output<PaginatorPageEvent>();

  onPage(event: PageEvent): void {
    this.pageChange.emit({ page: event.pageIndex + 1, per_page: event.pageSize });
  }
}
