import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';

interface GiftCardExport {
  public_id: string;
  status: 'queued' | 'running' | 'succeeded' | 'failed' | 'expired';
  created_at: string;
  expires_at?: string;
}

@Component({
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ActionButtonComponent, AlertComponent, EmptyStateComponent, LoadingBlockComponent, DatePipe, TranslatePipe],
  styleUrl: './gift-card-operations.scss',
  template: `
    <div class="gift-ops-bar">
        <div class="gift-ops-actions">
        <app-action-button
          variant="secondary"
          (clicked)="load()"
        >
          {{ 'giftCardOps.refresh' | translate }}
        </app-action-button>
        <app-action-button
          variant="primary"
          (clicked)="start()"
          [disabled]="busy()"
        >
          {{ 'giftCardOps.createExport' | translate }}
        </app-action-button>
      </div>
    </div>
    @if (error()) { <app-alert tone="danger"><bdi>{{ error() | translate }}</bdi></app-alert> }
    <section class="gift-ops-panel">
      @if (rows(); as page) {
        <ul>
          @for (row of page.items; track row.public_id) {
            <li>
              {{ row.created_at | date:'medium' }} · {{ ('giftCardOps.' + row.status) | translate }}
              @if (row.status === 'succeeded') {
                · <button type="button" class="gift-ops-link" (click)="download(row.public_id)">{{ 'giftCardOps.download' | translate }}</button>
              }
              @if (row.expires_at) { · {{ 'giftCardOps.expires' | translate }} {{ row.expires_at | date:'medium' }} }
            </li>
          } @empty { <li class="gift-ops-empty"><app-empty-state [title]="'giftCardOps.noExports' | translate" /></li> }
        </ul>
        <div class="gift-ops-actions">
          <app-action-button
            variant="secondary"
            [disabled]="page.pagination.current_page <= 1"
            (clicked)="load(page.pagination.current_page - 1)"
          >
            {{ 'giftCardOps.previous' | translate }}
          </app-action-button>
          <app-action-button
            variant="secondary"
            [disabled]="page.pagination.current_page >= page.pagination.last_page"
            (clicked)="load(page.pagination.current_page + 1)"
          >
            {{ 'giftCardOps.next' | translate }}
          </app-action-button>
        </div>
      } @else if (!error()) { <app-loading-block layout="table" [columnCount]="3" [label]="'giftCardOps.loading' | translate" /> }
    </section>`,
})
export class GiftCardExportsComponent {
  private readonly api = inject(ApiClient);
  private readonly destroyRef = inject(DestroyRef);
  readonly rows = signal<Paginated<GiftCardExport> | undefined>(undefined);
  readonly busy = signal(false);
  readonly error = signal('');

  constructor() { this.load(); }

  load(page = 1): void {
    this.error.set('');
    this.api.get<Paginated<GiftCardExport>>('gift-card-exports', { params: { page } })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (rows) => this.rows.set(rows), error: (error: ApiError) => this.fail(error) });
  }

  start(): void {
    this.busy.set(true);
    this.api.post('gift-card-exports')
      .pipe(finalize(() => this.busy.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: () => this.load(), error: (error: ApiError) => this.fail(error) });
  }

  download(id: string): void {
    this.api.getBlob(`gift-card-exports/${id}/download`)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (blob) => {
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = `gift-cards-${id}.csv`;
          link.click();
          setTimeout(() => URL.revokeObjectURL(url), 0);
        },
        error: (error: ApiError) => this.fail(error),
      });
  }

  private fail(error: ApiError): void {
    this.error.set(error.message || 'errors.generic');
  }
}
