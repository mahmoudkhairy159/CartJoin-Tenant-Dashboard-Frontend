import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { formWriteOptions } from '@shared/forms/form-write-options';

interface EarlyAccessChoice {
  offered: boolean;
  opted_in: boolean;
}

@Component({
  selector: 'app-storefront-early-access',
  standalone: true,
  imports: [ActionButtonComponent, LoadingBlockComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="early-access" aria-labelledby="storefront-early-access-title">
      <i class="ri-information-line" aria-hidden="true"></i>
      <div class="early-access__copy">
        <h2 id="storefront-early-access-title">{{ 'featurePolicies.earlyAccess.title' | translate }}</h2>
        @if (failed()) {
          <p role="alert">{{ 'featurePolicies.earlyAccess.unverified' | translate }}</p>
        } @else if (choice(); as state) {
          <p role="status">
            {{
              (state.opted_in && state.offered
                ? 'featurePolicies.earlyAccess.on'
                : state.offered
                  ? 'featurePolicies.earlyAccess.offered'
                  : 'featurePolicies.earlyAccess.notOffered'
              ) | translate
            }}
          </p>
          @if (state.offered || state.opted_in) {
            <p class="early-access__description">{{ 'featurePolicies.earlyAccess.catalogFilters' | translate }}</p>
          }
        } @else {
          <app-loading-block layout="cards" [label]="'featurePolicies.loading' | translate" />
        }
      </div>
      @if (failed()) {
        <app-action-button variant="secondary" [disabled]="busy()" (clicked)="load()">
          {{ 'actions.retry' | translate }}
        </app-action-button>
      } @else if (choice(); as state) {
        @if (state.offered || state.opted_in) {
          <app-action-button variant="secondary" [disabled]="busy()" (clicked)="update(!state.opted_in)">
            {{ (state.opted_in ? 'featurePolicies.earlyAccess.leave' : 'featurePolicies.earlyAccess.join') | translate }}
          </app-action-button>
        }
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
      margin-block-end: var(--appSpace4);
    }

    .early-access {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: var(--appSpace2) var(--appSpace3);
      padding: var(--appSpace2) var(--appSpace3);
      border: var(--appHairlineWidth) solid var(--appBorderColor);
      border-radius: var(--appRadiusControl);
      background: var(--appWarningSoftColor);
    }

    .early-access > i {
      align-self: start;
      color: var(--appWarningColor);
      font-size: var(--appIconSize);
    }

    .early-access__copy {
      display: flex;
      align-items: baseline;
      flex-wrap: wrap;
      flex: 1 1 min(100%, 15rem);
      gap: 0 var(--appSpace3);
      min-inline-size: 0;
      color: var(--appTextColor);
    }

    h2,
    p {
      margin: 0;
      font-size: var(--appTextSmall);
      line-height: 1.35;
      overflow-wrap: anywhere;
    }

    h2 {
      color: var(--appHeadingColor);
      font-weight: 600;
    }

    .early-access__description,
    app-loading-block {
      flex-basis: 100%;
    }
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
