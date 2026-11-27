import { WebhookEventLabelPipe } from '../webhook-event-label.pipe';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Paginated } from '@core/models/paginated.model';
import { WebhookRecoveryEntry } from '@domain/models/webhook.model';
import { DataTableComponent, DataTableColumn } from '@shared/components/data-table/data-table.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { deliveryStatusLabels } from './webhook-views';
import { WebhooksApiService } from '../services/webhooks-api.service';

@Component({
  selector: 'app-webhook-reconciliation',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [WebhookEventLabelPipe, RouterLink, TranslatePipe, DataTableComponent, DataTableCellDirective, EmptyStateComponent, ErrorStateComponent, LoadingBlockComponent],
  templateUrl: './webhook-reconciliation.component.html',
  styleUrl: './webhook-reconciliation.component.scss',
})
export class WebhookReconciliationComponent {
  private readonly api = inject(WebhooksApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  readonly page = signal<Paginated<WebhookRecoveryEntry> | null>(null);
  readonly loading = signal(true);
  readonly failed = signal(false);
  readonly pageSizeOptions = [15];
  readonly statusLabels = translatedComputed(() => deliveryStatusLabels(this.i18n));

  readonly columns = translatedComputed<readonly DataTableColumn<WebhookRecoveryEntry>[]>(() => [
    { key: 'event_type', header: this.i18n.instant('webhooks.deliveryColumns.event') },
    { key: 'endpoint', header: this.i18n.instant('webhooks.columns.url') },
    { key: 'status', header: this.i18n.instant('webhooks.deliveryColumns.status') },
    { key: 'references', header: this.i18n.instant('webhooks.reconciliation.references') },
    { key: 'retry_eligible', header: this.i18n.instant('webhooks.reconciliation.action') },
  ]);

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());
  }

  load(): void {
    const value = Number(this.route.snapshot.queryParamMap.get('page'));
    this.loading.set(true);
    this.failed.set(false);
    this.api.reconciliation(Number.isInteger(value) && value > 0 ? value : 1)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (page) => {
          this.page.set(page ?? null);
          this.loading.set(false);
        },
        error: () => {
          this.failed.set(true);
          this.loading.set(false);
        },
      });
  }

  moveTo(page: number): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: { page } });
  }
}
