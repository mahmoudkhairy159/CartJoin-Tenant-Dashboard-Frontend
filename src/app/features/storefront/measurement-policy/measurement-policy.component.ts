import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { MeasurementPolicy, MeasurementPolicyApiService } from './measurement-policy-api.service';
@Component({
  selector: 'app-shopping-measurement-policy',
  standalone: true,
  imports: [
    FormsModule,
    MatCheckboxModule,
    TranslatePipe,
    EntityCardComponent,
    ActionButtonComponent,
    AlertComponent,
    LoadingBlockComponent,
    StatusChipComponent,
    HasPermissionDirective,
  ],
  template: `
    <app-entity-card [title]="'shoppingMeasurementPolicy.title' | translate">
      <p class="measurement-policy__boundary">
        {{ 'shoppingMeasurementPolicy.boundary' | translate }}
      </p>
      @if (loading() && !policy()) {
        <app-loading-block
          layout="form"
          [repeat]="2"
          [label]="'shoppingMeasurementPolicy.loading' | translate"
        />
      }
      @if (policy(); as p) {
        <div class="measurement-policy__status" role="status">
          <app-status-chip
            [value]="
              (p.enabled ? 'shoppingMeasurementPolicy.enabled' : 'shoppingMeasurementPolicy.off')
                | translate
            "
            [variant]="p.enabled ? 'success' : 'neutral'"
            [outline]="true"
          />
          <span
            >{{ 'shoppingMeasurementPolicy.version' | translate }}
            <bdi>{{ p.notice_version }}</bdi></span
          >
        </div>
        <div class="measurement-policy__details">
          <figure class="measurement-policy__notice">
            <figcaption>{{ 'shoppingMeasurementPolicy.shopperNotice' | translate }}</figcaption>
            <p [attr.lang]="language()" dir="auto">{{ p.notice[language()] }}</p>
          </figure>
          <div class="measurement-policy__effect">
            <h3>{{ 'shoppingMeasurementPolicy.changeHeading' | translate }}</h3>
            <p>{{ 'shoppingMeasurementPolicy.changeEffect' | translate }}</p>
          </div>
        </div>
        <form
          *appHasPermission="'storefront.settings.manage'"
          class="measurement-policy__actions"
          [attr.aria-busy]="loading()"
          (ngSubmit)="save()"
        >
          <mat-checkbox
            name="optionalMeasurementEnabled"
            [ngModel]="enabled()"
            (ngModelChange)="enabled.set($event)"
            [disabled]="loading()"
          >
            {{ 'shoppingMeasurementPolicy.allow' | translate }}
          </mat-checkbox>
          <app-action-button
            type="submit"
            variant="primary"
            [loading]="loading()"
            [disabled]="enabled() === p.enabled"
          >
            {{ 'shoppingMeasurementPolicy.apply' | translate }}
          </app-action-button>
        </form>
      }
      @if (conflict()) {
        <app-alert tone="warning">{{ 'shoppingMeasurementPolicy.conflict' | translate }}</app-alert>
      }
      @if (error()) {
        <app-alert tone="danger">{{ 'shoppingMeasurementPolicy.error' | translate }}</app-alert>
        <app-action-button variant="secondary" [disabled]="loading()" (clicked)="load()">{{
          'shoppingMeasurementPolicy.retry' | translate
        }}</app-action-button>
      }
      @if (saved()) {
        <app-alert tone="success">{{ 'shoppingMeasurementPolicy.saved' | translate }}</app-alert>
      }
    </app-entity-card>
  `,
  styles: `
    :host {
      display: block;
      margin-block-end: var(--appContentGap);
    }

    .measurement-policy__boundary {
      max-inline-size: 75ch;
      margin: 0;
      color: var(--appMutedTextColor);
    }

    .measurement-policy__status {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--appSpace2) var(--appSpace3);
      margin-block: var(--appSpace4);
      color: var(--appMutedTextColor);
      font-size: var(--appTextSmall);
    }

    .measurement-policy__details {
      display: grid;
      grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
      gap: var(--appSpace4);
      align-items: start;
    }

    .measurement-policy__notice,
    .measurement-policy__effect {
      margin: 0;
      padding: var(--appSpace4);
      border: var(--appHairlineWidth) solid var(--appBorderColor);
      border-radius: var(--appRadiusControl);
      overflow-wrap: anywhere;
    }

    .measurement-policy__notice {
      background: var(--appMutedSurfaceColor);
    }

    figcaption,
    h3 {
      margin: 0 0 var(--appSpace2);
      color: var(--appHeadingColor);
      font-size: var(--appTextBody);
      font-weight: var(--cj-weight-semibold);
    }

    .measurement-policy__details p {
      margin: 0;
      color: var(--appTextColor);
      line-height: var(--cj-leading-normal);
    }

    .measurement-policy__actions {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: var(--appSpace3) var(--appContentGap);
      margin-block-start: var(--appSpace4);
      padding-block-start: var(--appSpace4);
      border-block-start: var(--appHairlineWidth) solid var(--appBorderColor);
    }

    @media (max-width: 767px) {
      .measurement-policy__details {
        grid-template-columns: minmax(0, 1fr);
      }
    }

    @media (max-width: 480px) {
      .measurement-policy__actions {
        align-items: flex-start;
        flex-direction: column;
      }
    }

    app-alert {
      display: block;
      margin-block-start: var(--appSpace3);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MeasurementPolicyComponent {
  private readonly api = inject(MeasurementPolicyApiService);
  private readonly destroy = inject(DestroyRef);
  readonly language = inject(I18nService).language;
  readonly policy = signal<MeasurementPolicy | null>(null);
  readonly enabled = signal(false);
  readonly loading = signal(false);
  readonly error = signal(false);
  readonly conflict = signal(false);
  readonly saved = signal(false);
  constructor() {
    this.load();
  }
  load() {
    if (this.loading()) return;
    this.loading.set(true);
    this.error.set(false);
    this.api
      .read()
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (p) => {
          this.policy.set(p);
          this.enabled.set(p.enabled);
          this.loading.set(false);
        },
        error: () => {
          this.error.set(true);
          this.loading.set(false);
        },
      });
  }
  save() {
    const p = this.policy();
    if (!p || this.loading() || p.enabled === this.enabled()) return;
    this.loading.set(true);
    this.saved.set(false);
    this.error.set(false);
    this.conflict.set(false);
    this.api
      .save(this.enabled(), p.notice_version)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (fresh) => {
          this.policy.set(fresh);
          this.enabled.set(fresh.enabled);
          this.loading.set(false);
          this.saved.set(true);
        },
        error: (error: ApiError) => {
          this.loading.set(false);
          if (error.statusCode === 409) {
            this.conflict.set(true);
            this.load();
          } else this.error.set(true);
        },
      });
  }
}
