import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { MatCardModule } from '@angular/material/card';

import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import { PageStatus } from '@shared/utils/page-status';

/**
 * Shared single-record shell. The header slot is deliberately outside the
 * state switch so a loaded entity remains identifiable when its body fails to
 * refresh. Visual chrome is global in `styles/_tables.scss`, following the
 * inline-state composition pattern.
 */
@Component({
  selector: 'app-detail-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatCardModule, ErrorStateComponent, LoadingBlockComponent, NotFoundStateComponent],
  template: `
    <section
      class="app-detail-page"
      [class.is-refreshing]="isRefreshing()"
      [attr.aria-busy]="status() === 'loading' || isRefreshing()"
    >
      <ng-content select="[detailPageHeader]" />

      @switch (status()) {
        @case ('loading') {
          <mat-card class="mb-25 tagus-card app-detail-page__state">
            <mat-card-content>
              <app-loading-block layout="detail" [label]="loadingLabel()" />
            </mat-card-content>
          </mat-card>
        }
        @case ('not-found') {
          <mat-card class="mb-25 tagus-card app-detail-page__state">
            <mat-card-content>
              <app-not-found-state
                [title]="notFoundTitle()"
                [description]="notFoundDescription()"
                [actionLabel]="notFoundActionLabel()"
                (action)="notFoundAction.emit()"
              />
            </mat-card-content>
          </mat-card>
        }
        @case ('error') {
          <mat-card class="mb-25 tagus-card app-detail-page__state">
            <mat-card-content>
              <app-error-state
                [title]="errorTitle()"
                [message]="errorMessage()"
                [retryLabel]="retryLabel()"
                (retry)="retry.emit()"
              />
            </mat-card-content>
          </mat-card>
        }
        @case ('ready') {
          <div class="app-detail-page__body">
            <ng-content />
          </div>
        }
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
      min-block-size: 100svh;
    }
  `,
})
export class DetailPageComponent {
  readonly status = input.required<PageStatus>();
  readonly refreshing = input(false);
  readonly loadingLabel = input.required<string>();
  readonly notFoundTitle = input.required<string>();
  readonly notFoundDescription = input.required<string>();
  readonly notFoundActionLabel = input.required<string>();
  readonly errorTitle = input.required<string>();
  readonly errorMessage = input.required<string>();
  readonly retryLabel = input.required<string>();

  readonly retry = output<void>();
  readonly notFoundAction = output<void>();

  readonly isRefreshing = computed(() => this.status() === 'ready' && this.refreshing());
}
