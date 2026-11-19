import { DecimalPipe, NgTemplateOutlet, PercentPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize } from 'rxjs';
import { ApiClient } from '@core/api/api-client.service';
import { I18nService } from '@core/i18n/i18n.service';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';

interface Metrics {
  impressions: number;
  clicks: number;
  ctr: number | null;
}

interface PlacementMetrics extends Metrics {
  placement: string;
}

interface BannerPerformance {
  from: string;
  to: string;
  retained_from: string;
  collection_enabled: boolean;
  totals: Metrics;
  placements: PlacementMetrics[];
  banners: {
    items: (PlacementMetrics & { banner_id: number; title: string | null })[];
    page: number;
    has_more: boolean;
  };
}

@Component({
  selector: 'app-banner-performance',
  imports: [
    DecimalPipe,
    PercentPipe,
    NgTemplateOutlet,
    FormsModule,
    MatButtonModule,
    TranslatePipe,
    EntityCardComponent,
  ],
  templateUrl: './banner-performance.component.html',
  styleUrl: './banner-performance.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BannerPerformanceComponent {
  private readonly api = inject(ApiClient);
  private readonly destroy = inject(DestroyRef);
  protected readonly i18n = inject(I18nService);
  protected readonly report = signal<BannerPerformance | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly today = new Date().toISOString().slice(0, 10);
  protected from = new Date(Date.now() - 29 * 86_400_000).toISOString().slice(0, 10);
  protected to = this.today;

  constructor() {
    this.load(this.from, this.to, 1);
  }

  protected apply(): void {
    if (
      !this.from ||
      !this.to ||
      this.from > this.to ||
      this.to > this.today ||
      Date.parse(this.to) - Date.parse(this.from) >= 180 * 86_400_000
    ) {
      this.error.set('bannerPerformance.invalidRange');
      return;
    }
    this.load(this.from, this.to, 1);
  }

  protected changePage(snapshot: BannerPerformance, page: number): void {
    this.load(snapshot.from, snapshot.to, page);
  }

  private load(from: string, to: string, page: number): void {
    if (this.loading()) return;
    this.loading.set(true);
    this.error.set(null);
    this.api
      .get<BannerPerformance>('reports/banner-performance', { params: { from, to, page } })
      .pipe(
        takeUntilDestroyed(this.destroy),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: (data) => {
          if (data) this.report.set(data);
          else this.error.set('bannerPerformance.error');
        },
        error: () => this.error.set('bannerPerformance.error'),
      });
  }
}
