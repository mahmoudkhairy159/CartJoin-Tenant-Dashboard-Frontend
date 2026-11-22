import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { MeasurementPolicy, MeasurementPolicyApiService } from './measurement-policy-api.service';
@Component({
  selector: 'app-shopping-measurement-policy',
  standalone: true,
  imports: [
    FormsModule,
    TranslatePipe,
    EntityCardComponent,
    ActionButtonComponent,
    AlertComponent,
    LoadingBlockComponent,
    HasPermissionDirective,
  ],
  template: `
    <app-entity-card [title]="'shoppingMeasurementPolicy.title' | translate">
      <p class="measurement-policy__boundary">{{ 'shoppingMeasurementPolicy.boundary' | translate }}</p>
      @if (loading() && !policy()) {
        <app-loading-block
          layout="form"
          [repeat]="2"
          [label]="'shoppingMeasurementPolicy.loading' | translate"
        />
      }
      @if (policy(); as p) {
        <p role="status">
          {{
            (p.enabled ? 'shoppingMeasurementPolicy.enabled' : 'shoppingMeasurementPolicy.off')
              | translate
          }}
          Â· {{ 'shoppingMeasurementPolicy.version' | translate }} <bdi>{{ p.notice_version }}</bdi>
        </p>
        <p class="measurement-policy__notice" [attr.lang]="language()" dir="auto">{{ p.notice[language()] }}</p>
        <p>{{ 'shoppingMeasurementPolicy.changeEffect' | translate }}</p>
        <form
          *appHasPermission="'storefront.settings.manage'"
          [attr.aria-busy]="loading()"
          (ngSubmit)="save()"
        >
          <label
            ><input
              type="checkbox"
              name="optionalMeasurementEnabled"
              [ngModel]="enabled()"
              (ngModelChange)="enabled.set($event)"
              [disabled]="loading()"
            />
            {{ 'shoppingMeasurementPolicy.allow' | translate }}</label
          >
          <app-action-button
            type="submit"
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

    p {
      max-inline-size: 75ch;
    }

    .measurement-policy__boundary {
      color: var(--appMutedTextColor);
    }

    .measurement-policy__notice {
      padding: var(--appSpace4);
      border: 1px solid var(--appBorderColor);
      border-radius: var(--appRadiusControl);
      background: var(--appElevatedSurfaceColor);
      overflow-wrap: anywhere;
    }

    form {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: var(--appSpace3) var(--appContentGap);
      margin-block-start: var(--appSpace4);
      padding-block-start: var(--appSpace4);
      border-block-start: 1px solid var(--appBorderColor);
    }

    label {
      display: flex;
      align-items: center;
      gap: var(--appSpace3);
      min-block-size: var(--cj-size-control);
    }

    input[type='checkbox'] {
      flex: 0 0 auto;
      inline-size: var(--appSpace4);
      block-size: var(--appSpace4);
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
