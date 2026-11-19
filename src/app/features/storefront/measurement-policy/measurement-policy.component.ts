import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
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
    HasPermissionDirective,
  ],
  template: `
    <app-entity-card [title]="'shoppingMeasurementPolicy.title' | translate">
      <p>{{ 'shoppingMeasurementPolicy.boundary' | translate }}</p>
      @if (loading()) {
        <p role="status">{{ 'shoppingMeasurementPolicy.loading' | translate }}</p>
      }
      @if (policy(); as p) {
        <p role="status">
          {{
            (p.enabled ? 'shoppingMeasurementPolicy.enabled' : 'shoppingMeasurementPolicy.off')
              | translate
          }}
          · {{ 'shoppingMeasurementPolicy.version' | translate }} <bdi>{{ p.notice_version }}</bdi>
        </p>
        <p>{{ p.notice[language()] }}</p>
        <p>{{ 'shoppingMeasurementPolicy.changeEffect' | translate }}</p>
        <form (ngSubmit)="save()" *appHasPermission="'storefront.settings.manage'">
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
          <app-action-button type="submit" [disabled]="loading() || enabled() === p.enabled">{{
            'shoppingMeasurementPolicy.apply' | translate
          }}</app-action-button>
        </form>
      }
      @if (conflict()) {
        <p role="alert">{{ 'shoppingMeasurementPolicy.conflict' | translate }}</p>
      }
      @if (error()) {
        <p role="alert">{{ 'shoppingMeasurementPolicy.error' | translate }}</p>
        <app-action-button [disabled]="loading()" (clicked)="load()">{{
          'shoppingMeasurementPolicy.retry' | translate
        }}</app-action-button>
      }
      @if (saved()) {
        <p role="status">{{ 'shoppingMeasurementPolicy.saved' | translate }}</p>
      }
    </app-entity-card>
  `,
  styles: `
    :host {
      display: block;
      margin-block-end: 24px;
    }
    p {
      max-inline-size: 85ch;
      line-height: 1.7;
    }
    form {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 20px;
      margin-block: 20px;
    }
    label {
      display: flex;
      align-items: center;
      gap: 12px;
      min-block-size: 44px;
    }
    input {
      inline-size: 20px;
      block-size: 20px;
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
