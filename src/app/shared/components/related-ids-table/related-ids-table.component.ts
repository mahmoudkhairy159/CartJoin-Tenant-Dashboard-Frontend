import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { EntityType } from '@shared/utils/entity-destinations';
import {
  DataTableComponent,
  DataTableColumn,
} from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';

/** A complete embedded relation from a show resource, not a client-paginated API list. */
@Component({
  selector: 'app-related-ids-table',
  imports: [DataTableComponent, EmptyStateComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (data().items.length) {
      <app-data-table
        [columns]="columns()"
        [data]="data()"
        [showPaginator]="false"
        [tableLabel]="label()"
      />
    } @else {
      <app-empty-state [title]="'relationships.empty' | translate" />
    }
  `,
})
export class RelatedIdsTableComponent {
  private readonly i18n = inject(I18nService);

  readonly records = input<readonly { id: number; name?: string | null }[]>([]);
  readonly ids = input<readonly number[]>([]);
  readonly type = input.required<EntityType>();
  readonly label = input.required<string>();
  readonly columns = translatedComputed<
    readonly DataTableColumn<{ id: number; name?: string | null }>[]
  >(() => [
    {
      key: 'id',
      header: this.i18n.instant('table.columns.id'),
      align: 'end',
      cell: (row) => row.id,
      reference: (row) => ({ type: this.type(), id: row.id }),
    },
    {
      key: 'name',
      header: this.label(),
      cell: (row) => row.name || this.label() + ' #' + row.id,
      reference: (row) => ({ type: this.type(), id: row.id }),
    },
  ]);
  readonly data = computed(() => {
    const items = [
      ...new Map(
        [...this.ids().map((id) => ({ id })), ...this.records()]
          .filter((row) => Number.isSafeInteger(row.id) && row.id > 0)
          .map((row) => [row.id, row]),
      ).values(),
    ];
    return {
      items,
      pagination: {
        total: items.length,
        per_page: Math.max(items.length, 1),
        current_page: 1,
        last_page: 1,
        from: items.length ? 1 : null,
        to: items.length || null,
      },
    };
  });
}
