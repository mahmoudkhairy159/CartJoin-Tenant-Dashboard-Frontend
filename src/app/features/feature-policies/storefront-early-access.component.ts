import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { formWriteOptions } from '@shared/forms/form-write-options';

interface EarlyAccessChoice {
  offered: boolean;
  opted_in: boolean;
}

@Component({
  selector: 'app-storefront-early-access',
  standalone: true,
  imports: [ActionButtonComponent, EntityCardComponent, LoadingBlockComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-entity-card [title]="'featurePolicies.earlyAccess.title' | translate">
      <p>{{ 'featurePolicies.earlyAccess.catalogFilters' | translate }}</p>
      @if (failed()) {
        <p role="alert">{{ 'featurePolicies.earlyAccess.unverified' | translate }}</p>
        <app-action-button variant="secondary" [disabled]="busy()" (clicked)="load()">
          {{ 'actions.retry' | translate }}
        </app-action-button>
      } @else if (choice(); as state) {
        <p role="status">
          {{ (state.opted_in && state.offered ? 'featurePolicies.earlyAccess.on'
            : state.offered ? 'featurePolicies.earlyAccess.offered'
            : 'featurePolicies.earlyAccess.notOffered') | translate }}
        </p>
        @if (state.offered || state.opted_in) {
          <app-action-button variant="secondary" [disabled]="busy()" (clicked)="update(!state.opted_in)">
            {{ (state.opted_in ? 'featurePolicies.earlyAccess.leave' : 'featurePolicies.earlyAccess.join') | translate }}
          </app-action-button>
        }
      } @else {
        <app-loading-block layout="cards" [label]="'featurePolicies.loading' | translate" />
      }
    </app-entity-card>
  `,
})
export class StorefrontEarlyAccessComponent {
  private readonly api = inject(ApiClient);
  private readonly destroyRef = inject(DestroyRef);
  private readonly path = 'storefront/early-access/catalog-quick-filters';

  readonly choice = signal<EarlyAccessChoice | null>(null);
  readonly busy = signal(false);
  readonly failed = signal(false);

  constructor() {
    this.load();
  }

  load(): void {
    this.readOrWrite();
  }

  update(optedIn: boolean): void {
    this.readOrWrite(optedIn);
  }

  private readOrWrite(optedIn?: boolean): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.failed.set(false);
    const request = optedIn === undefined
      ? this.api.get<EarlyAccessChoice>(this.path)
      : this.api.put<EarlyAccessChoice>(this.path, { opted_in: optedIn }, formWriteOptions());

    request.pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.busy.set(false))).subscribe({
      next: (value) => {
        const valid = typeof value?.offered === 'boolean' && typeof value.opted_in === 'boolean';
        this.choice.set(valid ? value : null);
        this.failed.set(!valid);
      },
      error: () => {
        this.choice.set(null);
        this.failed.set(true);
      },
    });
  }
}
