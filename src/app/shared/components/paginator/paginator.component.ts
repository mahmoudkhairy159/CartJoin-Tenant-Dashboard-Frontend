import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatPaginatorIntl, MatPaginatorModule, PageEvent } from '@angular/material/paginator';

import { AppPaginatorIntl } from '@core/i18n/app-paginator-intl';
import { Paginated } from '@core/models/paginated.model';

export interface PaginatorPageEvent {
  page: number;
  per_page: number;
}

/** panelClass for the page-size dropdown panel — styled in `_overlays.scss`. */
const PAGINATOR_SELECT_CONFIG = { panelClass: 'paginator-page-size-panel' };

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
  providers: [{ provide: MatPaginatorIntl, useClass: AppPaginatorIntl }],
  imports: [MatPaginatorModule],
  template: `
    @if (data(); as page) {
      <mat-paginator
        [length]="page.pagination.total"
        [pageIndex]="page.pagination.current_page - 1"
        [pageSize]="page.pagination.per_page"
        [pageSizeOptions]="pageSizeOptions()"
        [disabled]="disabled()"
        [selectConfig]="paginatorSelectConfig"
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
  readonly disabled = input(false);
  readonly pageChange = output<PaginatorPageEvent>();

  /** Stable config object — template binds it so AOT sees a class member. */
  readonly paginatorSelectConfig = PAGINATOR_SELECT_CONFIG;

  onPage(event: PageEvent): void {
    this.pageChange.emit({ page: event.pageIndex + 1, per_page: event.pageSize });
  }
}
