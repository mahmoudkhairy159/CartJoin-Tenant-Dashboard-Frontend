import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { StorefrontApiService } from '../services/storefront-api.service';
import { StorefrontPublication } from '../storefront-design.model';

@Component({
  selector: 'app-storefront-publications',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, TranslatePipe, ActionButtonComponent, AlertComponent],
  template: `
    <div class="mt-3 mb-3">
      <app-action-button variant="secondary" (clicked)="toggle()">
        {{ (opened() ? 'storefront.publications.hide' : 'storefront.publications.show') | translate }}
      </app-action-button>
      @if (opened()) {
        @if (loading()) {
          <p class="muted-color mt-2" role="status">{{ 'settingsRevision.history.loading' | translate }}</p>
        } @else if (failed()) {
          <app-alert tone="warning">{{ 'storefront.publications.loadError' | translate }}</app-alert>
          <app-action-button variant="secondary" (clicked)="reload()">{{ 'actions.retry' | translate }}</app-action-button>
        } @else {
          <ul class="list-group list-group-flush mt-2">
            @for (item of records(); track item.id) {
              <li class="list-group-item d-flex flex-wrap align-items-center justify-content-between gap-2">
                <div>
                  {{ item.published_at | date:'medium' }}
                  · {{ 'settingsRevision.history.version' | translate:{ revision: item.revision } }}
                  · {{ ('storefront.publications.scope.' + item.scope) | translate }}
                  @if (item.actor_id !== null) { · <bdi>#{{ item.actor_id }}</bdi> }
                </div>
                <app-action-button variant="secondary" [disabled]="disabled()" (clicked)="restored.emit(item.id)">
                  {{ 'storefront.publications.restoreDraft' | translate }}
                </app-action-button>
              </li>
            } @empty {
              <li class="list-group-item muted-color">{{ 'storefront.publications.empty' | translate }}</li>
            }
          </ul>
        }
      }
    </div>
  `,
})
export class StorefrontPublicationsComponent {
  private readonly api = inject(StorefrontApiService);
  private readonly destroyRef = inject(DestroyRef);
  readonly area = input.required<'design' | 'home-config'>();
  readonly disabled = input(false);
  readonly restored = output<number>();
  readonly records = signal<readonly StorefrontPublication[]>([]);
  readonly opened = signal(false);
  readonly loading = signal(false);
  readonly failed = signal(false);

  toggle(): void {
    this.opened.update((open) => !open);
    if (this.opened()) this.reload();
  }

  reload(): void {
    if (this.loading()) return;
    this.loading.set(true);
    this.failed.set(false);
    this.api.previousPublications(this.area()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (records) => {
        this.records.set(records ?? []);
        this.loading.set(false);
      },
      error: () => {
        this.failed.set(true);
        this.loading.set(false);
      },
    });
  }
}
