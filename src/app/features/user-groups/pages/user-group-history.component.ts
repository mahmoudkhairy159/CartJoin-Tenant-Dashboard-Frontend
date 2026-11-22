import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize } from 'rxjs';
import { Paginated } from '@core/models/paginated.model';
import { UserGroupHistoryEntry } from '@domain/models/price-list.model';
import { PriceListsApiService } from '@features/price-lists/services/price-lists-api.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';

@Component({
  selector: 'app-user-group-history',
  imports: [
    DatePipe,
    TranslatePipe,
    ActionButtonComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-entity-card [title]="'userGroups.history.title' | translate">
      <div entityCardActions class="d-flex">
        <app-action-button routerLink=".." variant="secondary">
          {{ 'userGroups.detail.title' | translate }}
        </app-action-button>
      </div>
      @if (failed()) {
        <app-error-state
          [title]="'userGroups.history.title' | translate"
          [message]="'errors.generic' | translate"
          [retryLabel]="'actions.retry' | translate"
          (retry)="load()"
        />
      } @else if (page(); as result) {
        @if (result.items.length) {
          <ul class="group-history__entries" [attr.aria-busy]="busy()">
            @for (entry of result.items; track entry.id) {
              <li>
                <div class="group-history__heading">
                  <strong>{{ ('userGroups.history.' + entry.event.split('.')[1]) | translate }}</strong>
                  <time [attr.datetime]="entry.created_at">
                    {{ entry.created_at | date: 'medium' }}
                  </time>
                </div>
                @if (entry.actor_id) {
                  <div>{{ 'userGroups.history.operator' | translate: { id: entry.actor_id } }}</div>
                }
                @if (entry.customer_ids.length) {
                  <div>
                    {{ 'userGroups.history.customers' | translate }}
                    <bdi dir="ltr">{{ entry.customer_ids.join(', ') }}</bdi>
                  </div>
                }
              </li>
            }
          </ul>
        } @else {
          <app-empty-state icon="ri-history-line" [title]="'userGroups.history.empty' | translate" />
        }
        @if (result.pagination.last_page > 1) {
          <nav class="group-history__pagination" [attr.aria-label]="'userGroups.history.title' | translate">
            <app-action-button variant="secondary" [disabled]="busy() || result.pagination.current_page <= 1"
              (clicked)="load(result.pagination.current_page - 1)">{{ 'reviews.reports.previous' | translate }}</app-action-button>
            <bdi dir="ltr">{{ result.pagination.current_page }} / {{ result.pagination.last_page }}</bdi>
            <app-action-button variant="secondary" [disabled]="busy() || result.pagination.current_page >= result.pagination.last_page"
              (clicked)="load(result.pagination.current_page + 1)">{{ 'reviews.reports.next' | translate }}</app-action-button>
          </nav>
        }
      } @else {
        <app-loading-block layout="cards" [label]="'userGroups.detail.loading' | translate" />
      }
    </app-entity-card>
  `,
  styles: `
    .group-history__entries {
      margin: 0;
      padding: 0;
      list-style: none;
    }

    li {
      display: grid;
      gap: var(--appSpace1);
      overflow-wrap: anywhere;
      padding-block: var(--appSpace3);
    }

    li + li {
      border-block-start: var(--appHairlineWidth) solid var(--appBorderColor);
    }

    .group-history__heading,
    .group-history__pagination {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--appSpace2) var(--appSpace3);
    }

    .group-history__heading {
      justify-content: space-between;
    }

    time {
      color: var(--appMutedTextColor);
    }

    .group-history__pagination {
      padding-block-start: var(--appSpace3);
    }
  `,
})
export class UserGroupHistoryComponent {
  private readonly api = inject(PriceListsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  readonly page = signal<Paginated<UserGroupHistoryEntry> | null>(null);
  readonly failed = signal(false);
  readonly busy = signal(false);

  constructor() {
    this.load();
  }

  load(page = 1): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.failed.set(false);
    const id = Number(this.route.snapshot.paramMap.get('id'));
    this.api.userGroupHistory(id, page)
      .pipe(finalize(() => this.busy.set(false)), takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (result) => this.page.set(result ?? null),
        error: () => this.failed.set(true),
      });
  }
}
