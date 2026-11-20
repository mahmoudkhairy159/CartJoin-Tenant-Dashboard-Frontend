import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { TranslatePipe } from '@ngx-translate/core';

import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { SkeletonComponent, SkeletonKind } from '@cartjoin/dashboard-core/skeleton';

/** Per-widget lifecycle — see `DashboardComponent`. */
export type DashboardTileStatus = 'loading' | 'ready' | 'unavailable' | 'hidden' | 'error';

/**
 * One Tagus `tagus-card` around a dashboard widget, owning the widget's own
 * loading / error / unavailable treatment so the page composes cards and
 * never repeats the state switch. A `hidden` widget (a 404 — the key left the
 * server registry) renders nothing at all, not even the card.
 *
 * Content is projected only once the widget is `ready`, so a panel body can
 * assume its data exists.
 */
@Component({
  selector: 'app-dashboard-tile',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatCardModule, TranslatePipe, ErrorStateComponent, SkeletonComponent],
  template: `
    @if (status() !== 'hidden') {
      <mat-card
        class="tagus-card mb-4 dashboard-tile"
        [class.dashboard-tile--flush]="flush()"
        [attr.data-testid]="'dashboard-widget-' + widgetKey()"
      >
        @if (showHeading()) {
          <mat-card-header [class.border-bottom]="divider()">
            <div class="dashboard-tile__heading">
              <h5 class="mb-0">{{ title() }}</h5>
              @if (subtitle(); as copy) {
                <span class="dashboard-tile__subtitle gray-color">{{ copy }}</span>
              }
            </div>
            <ng-content select="[tileActions]" />
          </mat-card-header>
        }

        <mat-card-content [attr.aria-busy]="refreshing() || null">
          @switch (status()) {
            @case ('loading') {
              <cj-skeleton
                [attr.data-testid]="'dashboard-widget-skeleton-' + widgetKey()"
                [kind]="skeletonKind()"
                [columns]="skeletonColumns()"
                [label]="'loading.skeleton' | translate"
                [repeat]="skeletonKind() === 'chart' ? 1 : skeletonRows()"
                style="--cj-skeleton-chart-size: 270px"
              />
            }
            @case ('error') {
              <app-error-state
                [attr.data-testid]="'dashboard-widget-error-' + widgetKey()"
                [title]="'page.dashboard.widgets.error.title' | translate"
                [message]="errorMessage() | translate"
                [retryLabel]="'actions.retry' | translate"
                (retry)="retry.emit()"
              />
            }
            @case ('unavailable') {
              <p
                class="gray-color mb-0 dashboard-tile__unavailable"
                [attr.data-testid]="'dashboard-widget-unavailable-' + widgetKey()"
              >
                <i class="ri-eye-off-line" aria-hidden="true"></i>
                {{ 'page.dashboard.widgets.unavailable' | translate }}
              </p>
            }
            @default {
              <ng-content />
            }
          }
        </mat-card-content>
      </mat-card>
    }
  `,
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
      block-size: 100%;
    }

    .dashboard-tile {
      height: 100%;
      margin-block-end: 0 !important;
    }

    .dashboard-tile__heading {
      display: flex;
      flex-direction: column;
      gap: var(--cj-space-1);
      min-width: 0;
    }

    .dashboard-tile__subtitle {
      font-size: var(--cj-text-xs);
      color: var(--cj-muted);
    }

    .dashboard-tile__unavailable {
      display: flex;
      align-items: center;
      gap: var(--cj-space-2);
      font-size: var(--cj-text-sm);
    }

    /* Tables sit edge to edge inside the card, like Tagus recent-orders. */
    .dashboard-tile--flush ::ng-deep .mat-mdc-card-content {
      padding-inline: 0;
      padding-block-end: 0;
    }
  `,
})
export class DashboardTileComponent {
  readonly widgetKey = input.required<string>();
  readonly status = input.required<DashboardTileStatus>();
  readonly title = input.required<string>();
  readonly subtitle = input<string | null>(null);
  readonly errorMessage = input('errors.generic');
  readonly skeletonRows = input(3);
  readonly skeletonColumns = input(4);
  readonly skeletonKind = input<SkeletonKind>('text');
  readonly refreshing = input(false);
  /** Draw the Tagus header rule under the title. */
  readonly divider = input(true);
  readonly showHeading = input(true);
  /** Remove the content padding so an embedded table meets the card edge. */
  readonly flush = input(false);
  readonly retry = output<void>();
}
