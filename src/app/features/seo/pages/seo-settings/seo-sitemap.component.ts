import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';

import { ApiError } from '@core/models/api-error.model';
import { SeoSitemapStatus } from '@domain/models/seo.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { SeoApiService } from '../../services/seo-api.service';

@Component({
  selector: 'app-seo-sitemap',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    ActionButtonComponent,
    AlertComponent,
    EntityCardComponent,
    LoadingBlockComponent,
    LocalDateTimePipe,
  ],
  templateUrl: './seo-sitemap.component.html',
})
export class SeoSitemapComponent {
  private readonly api = inject(SeoApiService);
  private readonly confirm = createConfirmAction();
  private readonly destroyRef = inject(DestroyRef);

  readonly status = signal<SeoSitemapStatus | null>(null);
  readonly loading = signal(false);
  readonly loadError = signal<string | null>(null);

  constructor() {
    this.reload();
  }

  reload(): void {
    if (this.loading()) return;

    this.loading.set(true);
    this.loadError.set(null);
    this.api
      .sitemapStatus()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (status) => {
          this.loading.set(false);
          this.status.set(status ?? null);
        },
        error: (error: ApiError) => {
          this.loading.set(false);
          this.loadError.set(error.message || 'errors.generic');
        },
      });
  }

  confirmRegenerate(): void {
    this.confirm.run(
      {
        title: 'seo.sitemap.title',
        body: 'seo.sitemap.prompt',
        confirmLabel: 'seo.sitemap.confirm',
        destructive: false,
      },
      () => this.api.regenerateSitemap(formWriteOptions()),
      { success: 'seo.sitemap.queued', onSuccess: () => this.reload() },
    );
  }
}
