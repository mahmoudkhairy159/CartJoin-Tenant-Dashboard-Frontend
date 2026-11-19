import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable } from 'rxjs';
import { ApiClient } from '@core/api/api-client.service';
import { ApiError } from '@core/models/api-error.model';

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
  imports: [FormsModule, MatButtonModule, MatCardModule, TranslatePipe],
  template: `
    <mat-card class="billing-card">
      <h2>{{ 'planNotices.title' | translate }}</h2>
      @if (busy()) { <p role="status">{{ 'billing.loading' | translate }}</p> }
      @if (error(); as message) { <p role="alert">{{ message | translate }}</p> }
      @if (feedback(); as message) { <p role="status">{{ message | translate }}</p> }
      @if (settings(); as data) {
        @if (data.can_manage) {
          <fieldset [disabled]="busy()">
            <legend>{{ 'planNotices.delivery' | translate }}</legend>
            <label for="billing-notification-mode">{{ 'planNotices.channel' | translate }}</label>
            <select id="billing-notification-mode" [ngModel]="mode()" (ngModelChange)="mode.set($event)">
              <option [ngValue]="1">{{ 'planNotices.inApp' | translate }}</option>
              <option [ngValue]="2">{{ 'planNotices.inAppAndEmail' | translate }}</option>
            </select>
            @if (data.delegates.length) {
              <p>{{ 'planNotices.delegates' | translate }}</p>
              @for (delegate of data.delegates; track delegate.id) {
                <p><label>
                  <input type="checkbox" [checked]="delegates().includes(delegate.id)"
                    (change)="select(delegate.id, $any($event.target).checked)" />
                  {{ delegate.name }}
                </label></p>
              }
            }
            <button mat-stroked-button type="button" (click)="save()">
              {{ 'planNotices.save' | translate }}
            </button>
          </fieldset>
        } @else {
          <p>{{ (data.mode === 1 ? 'planNotices.inApp' : 'planNotices.inAppAndEmail') | translate }}</p>
        }
        @if (mode() === 2 && !data.email_enabled) {
          <p>{{ 'planNotices.mailUnavailable' | translate }}</p>
        }
        <p>{{ ('planNotices.email.' + data.email_status) | translate }}</p>
        @if (data.can_verify && data.email_status === 'unverified' && data.email_enabled) {
          <button mat-stroked-button type="button" [disabled]="busy()" (click)="sendCode()">
            {{ 'planNotices.sendCode' | translate }}
          </button>
          @if (challenged()) {
            <form (ngSubmit)="verify()">
              <label for="billing-email-code">{{ 'planNotices.code' | translate }}</label>
              <input id="billing-email-code" name="billingCode" [ngModel]="code()"
                (ngModelChange)="code.set($event)" dir="ltr" inputmode="numeric"
                autocomplete="one-time-code" maxlength="6" required />
              <button mat-stroked-button type="submit" [disabled]="busy() || code().length !== 6">
                {{ 'planNotices.verify' | translate }}
              </button>
            </form>
          }
        }
      } @else if (!busy()) {
        <button mat-button type="button" (click)="load()">{{ 'actions.retry' | translate }}</button>
      }
    </mat-card>
  `,
  styles: `
    :host { display: block; margin-block-start: 24px; }
    mat-card { padding: 20px; }
    fieldset { display: grid; justify-items: start; gap: 8px; }
    form { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-block-start: 12px; }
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
