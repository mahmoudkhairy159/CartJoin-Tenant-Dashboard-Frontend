import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable } from 'rxjs';
import { ApiClient } from '@core/api/api-client.service';
import { ApiError } from '@core/models/api-error.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { SkeletonComponent } from '@cartjoin/dashboard-core/skeleton';

interface BillingNotificationSettings {
  mode: 1 | 2;
  can_manage: boolean;
  can_verify?: boolean;
  email_enabled: boolean;
  email_status: 'verified' | 'unverified' | 'missing';
  delegates: { id: number; name: string; selected: boolean }[];
}

@Component({
  selector: 'app-billing-notification-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    TranslatePipe,
    ActionButtonComponent,
    AlertComponent,
    SkeletonComponent,
  ],
  template: `
    <section class="notice-settings" [attr.aria-label]="'planNotices.title' | translate" [attr.aria-busy]="busy()">
        @if (busy() && !settings()) {
          <cj-skeleton kind="form" [label]="'billing.loading' | translate" [columns]="1" [repeat]="3" />
        }
        @if (error(); as message) {
          <app-alert class="notice" tone="danger">{{ message | translate }}</app-alert>
        }
        @if (feedback(); as message) {
          <app-alert class="notice" tone="success">{{ message | translate }}</app-alert>
        }
        @if (settings(); as data) {
          <div class="notice-status">
            <i class="ri-information-line" aria-hidden="true"></i>
            <p>
              {{ (data.mode === 1 ? 'planNotices.inApp' : 'planNotices.inAppAndEmail') | translate }}
              <span aria-hidden="true">·</span>
              {{ ('planNotices.email.' + data.email_status) | translate }}
            </p>
          </div>
          @if (data.can_manage) {
            <details class="notice-options">
              <summary>{{ 'planNotices.title' | translate }}</summary>
            <fieldset [disabled]="busy()">
              <legend>{{ 'planNotices.delivery' | translate }}</legend>
              <label class="field-label" for="billing-notification-mode">{{ 'planNotices.channel' | translate }}</label>
              <select id="billing-notification-mode" class="input-control" [ngModel]="mode()" (ngModelChange)="mode.set($event)">
                <option [ngValue]="1">{{ 'planNotices.inApp' | translate }}</option>
                <option [ngValue]="2">{{ 'planNotices.inAppAndEmail' | translate }}</option>
              </select>
              @if (data.delegates.length) {
                <p class="field-label">{{ 'planNotices.delegates' | translate }}</p>
                @for (delegate of data.delegates; track delegate.id) {
                  <label class="check">
                    <input type="checkbox" [checked]="delegates().includes(delegate.id)"
                      (change)="select(delegate.id, $any($event.target).checked)" />
                    <bdi>{{ delegate.name }}</bdi>
                  </label>
                }
              }
              <app-action-button variant="primary" [disabled]="busy()" (clicked)="save()">
                {{ 'planNotices.save' | translate }}
              </app-action-button>
            </fieldset>
            </details>
          }
          <div class="notice-email">
            @if (mode() === 2 && !data.email_enabled) {
              <p class="caption">{{ 'planNotices.mailUnavailable' | translate }}</p>
            }
            @if (data.can_verify && data.email_status === 'unverified' && data.email_enabled) {
              <app-action-button
                variant="secondary"
                icon="ri-mail-send-line"
                [disabled]="busy()"
                (clicked)="sendCode()"
              >
                {{ 'planNotices.sendCode' | translate }}
              </app-action-button>
              @if (challenged()) {
                <form (ngSubmit)="verify()">
                  <div class="tagus-form-group without-icon">
                    <label for="billing-email-code">{{ 'planNotices.code' | translate }}</label>
                    <input
                      id="billing-email-code"
                      class="input-control"
                      name="billingCode"
                      [ngModel]="code()"
                      (ngModelChange)="code.set($event)"
                      dir="ltr"
                      inputmode="numeric"
                      autocomplete="one-time-code"
                      maxlength="6"
                      required
                    />
                  </div>
                  <app-action-button
                    variant="secondary"
                    type="submit"
                    [disabled]="busy() || code().length !== 6"
                  >
                    {{ 'planNotices.verify' | translate }}
                  </app-action-button>
                </form>
              }
            }
          </div>
        } @else if (!busy()) {
          <app-action-button variant="text" icon="ri-refresh-line" (clicked)="load()">
            {{ 'actions.retry' | translate }}
          </app-action-button>
        }
    </section>
  `,
  styles: `
    :host { display: block; }
    .notice { display: block; margin-block-end: var(--cj-space-4); }
    fieldset {
      display: grid;
      justify-items: start;
      gap: var(--cj-space-2);
      margin: 0 0 var(--cj-space-4);
      padding: 0;
      border: 0;
    }
    legend {
      margin-block-end: var(--cj-space-2);
      color: var(--cj-ink);
      font-size: var(--cj-text-md);
      font-weight: var(--cj-weight-medium);
    }
    .field-label { margin: 0; color: var(--cj-text); font-size: var(--cj-text-sm); font-weight: var(--cj-weight-medium); }
    .check { display: inline-flex; align-items: center; gap: var(--cj-space-2); font-size: var(--cj-text-md); }
    .caption { color: var(--cj-muted); font-size: var(--cj-text-sm); }
    select.input-control { max-inline-size: 20rem; }

    .notice-status {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      gap: var(--appSpace1) var(--appSpace2);
      color: var(--appMutedTextColor);
      font-size: var(--appTextSmall);
    }

    .notice-status p {
      margin: 0;
    }

    .notice-options summary {
      min-block-size: var(--appTouchTarget);
      align-content: center;
      color: var(--appHeadingColor);
      font-weight: 600;
      cursor: pointer;
    }

    .notice-email:not(:empty) {
      margin-block-start: var(--appSpace3);
    }

    .notice-email > .caption:last-child {
      margin-block-end: 0;
    }

    .notice-email form {
      display: flex;
      align-items: end;
      flex-wrap: wrap;
      gap: var(--appSpace3);
      margin-block-start: var(--appSpace4);
    }

    .notice-email .tagus-form-group {
      flex: 0 1 12rem;
      min-inline-size: 0;
      margin: 0;
    }
  `,
})
export class BillingNotificationSettingsComponent {
  private readonly api = inject(ApiClient);
  private readonly destroyRef = inject(DestroyRef);
  private readonly path = 'subscription/notifications';
  readonly settings = signal<BillingNotificationSettings | null>(null);
  readonly mode = signal<1 | 2>(1);
  readonly delegates = signal<number[]>([]);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly feedback = signal('');
  readonly challenged = signal(false);
  readonly code = signal('');

  constructor() {
    this.load();
  }

  load(): void {
    this.request(this.api.get<BillingNotificationSettings>(this.path));
  }

  select(id: number, checked: boolean): void {
    this.delegates.update((ids) => checked ? [...ids, id] : ids.filter((item) => item !== id));
  }

  save(): void {
    if (!this.settings()?.can_manage) return;
    this.request(this.api.put<BillingNotificationSettings>(this.path, {
      mode: this.mode(),
      delegate_ids: this.delegates(),
    }), 'planNotices.saved');
  }

  sendCode(): void {
    this.request(this.api.post<BillingNotificationSettings>(this.path + '/email/challenge', {}),
      'planNotices.codeSent', () => this.challenged.set(true), false);
  }

  verify(): void {
    const code = this.code().trim().replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) & 15));
    if (!/^\d{6}$/.test(code)) return;
    this.request(this.api.post<BillingNotificationSettings>(this.path + '/email/verify', { code }),
      'planNotices.verified', () => {
        this.challenged.set(false);
        this.code.set('');
      }, false);
  }

  private request(
    source: Observable<BillingNotificationSettings | undefined>,
    feedback = '',
    completed?: () => void,
    updateDraft = true,
  ): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.feedback.set('');
    source.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (data) => {
        this.busy.set(false);
        if (!data) {
          this.error.set('planNotices.error');
          return;
        }
        this.settings.set(data);
        if (updateDraft) {
          this.mode.set(data.mode);
          this.delegates.set(data.delegates.filter((delegate) => delegate.selected).map(({ id }) => id));
        }
        this.feedback.set(feedback);
        completed?.();
      },
      error: (error: ApiError) => {
        this.busy.set(false);
        this.error.set(error.errors?.['code']?.[0] ?? error.errors?.['delegate_ids']?.[0] ?? error.message ?? 'planNotices.error');
      },
    });
  }
}
