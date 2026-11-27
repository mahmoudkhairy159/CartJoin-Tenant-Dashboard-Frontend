import { DatePipe, JsonPipe, KeyValuePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { EMPTY } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { settingsWriteOptions } from '@core/api/settings-revision';
import { ApiError } from '@core/models/api-error.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';

interface SettingsHistoryEntry {
  id: number;
  revision: number;
  actor_type: string | null;
  actor_id: number | null;
  changed_at: string;
  reason?: string;
  changes: Record<string, { old: unknown; new: unknown }>;
  redacted_keys?: string[];
  restorable: boolean;
}

@Component({
  selector: 'app-settings-history',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, JsonPipe, KeyValuePipe, TranslatePipe, ActionButtonComponent, AlertComponent],
  template: `
    <section class="revision-history">
      <app-action-button variant="secondary" (clicked)="toggle()">
        {{
          (opened() ? 'settingsRevision.history.hide' : 'settingsRevision.history.show') | translate
        }}
      </app-action-button>
      @if (opened()) {
        @if (error(); as message) {
          <app-alert tone="warning">{{ message | translate }}</app-alert>
          <app-action-button variant="secondary" (clicked)="load()">{{
            'actions.retry' | translate
          }}</app-action-button>
        } @else if (loading()) {
          <p class="revision-history__state" role="status">
            {{ 'settingsRevision.history.loading' | translate }}
          </p>
        } @else {
          @for (item of entries(); track item.id) {
            <details class="revision-history__entry">
              <summary>
                {{ item.changed_at | date: 'medium' }}
                · {{ 'settingsRevision.history.version' | translate: { revision: item.revision } }}
                @if (item.actor_type && item.actor_id !== null) {
                  · <bdi>{{ item.actor_type }} #{{ item.actor_id }}</bdi>
                }
              </summary>
              @if (item.reason) {
                <p>
                  <bdi>{{ item.reason }}</bdi>
                </p>
              }
              <dl>
                @for (change of item.changes | keyvalue; track change.key) {
                  <dt>
                    <bdi>{{ change.key }}</bdi>
                  </dt>
                  @if (item.redacted_keys?.includes(change.key)) {
                    <dd>{{ 'settingsRevision.history.redacted' | translate }}</dd>
                  } @else {
                    <dd>
                      <bdi>{{ change.value.old | json }}</bdi>
                      → <bdi>{{ change.value.new | json }}</bdi>
                    </dd>
                  }
                }
              </dl>
              @if (canWrite() && item.restorable) {
                <app-action-button
                  variant="secondary"
                  [disabled]="dirty() || !revision()"
                  (clicked)="restore(item.id)"
                >
                  {{ 'settingsRevision.history.restore' | translate }}
                </app-action-button>
              }
            </details>
          } @empty {
            <p class="revision-history__state">
              {{ 'settingsRevision.history.empty' | translate }}
            </p>
          }
        }
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
    }

    .revision-history {
      display: grid;
      justify-items: start;
      gap: var(--appSpace3);
    }

    .revision-history__state {
      margin: 0;
      color: var(--appMutedTextColor);
    }

    .revision-history__entry {
      min-inline-size: 0;
      max-inline-size: 100%;
      padding: var(--appSpace3);
      border: var(--appHairlineWidth) solid var(--appBorderColor);
      border-radius: var(--appRadiusControl);
      overflow-wrap: anywhere;
    }

    .revision-history__entry summary {
      color: var(--appHeadingColor);
      cursor: pointer;
    }

    .revision-history__entry summary:focus-visible {
      outline: var(--appFocusRingWidth) solid var(--appFocusRingColor);
      outline-offset: var(--appHairlineWidth);
    }

    .revision-history__entry[open] summary {
      margin-block-end: var(--appSpace3);
    }
  `,
})
export class SettingsHistoryComponent {
  private readonly api = inject(ApiClient);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirm = createConfirmAction();
  private request = 0;

  readonly path = input.required<string>();
  readonly revision = input<string | null>(null);
  readonly dirty = input(false);
  readonly canWrite = input(false);
  readonly restored = output<void>();

  readonly opened = signal(false);
  readonly entries = signal<readonly SettingsHistoryEntry[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  constructor() {
    effect(() => {
      this.path();
      this.request++;
      this.opened.set(false);
      this.entries.set([]);
      this.loading.set(false);
      this.error.set(null);
    });
  }

  toggle(): void {
    this.opened.update((opened) => !opened);
    if (this.opened()) this.load();
  }

  load(): void {
    const current = ++this.request;
    this.loading.set(true);
    this.error.set(null);
    this.api
      .get<readonly SettingsHistoryEntry[]>(`${this.path()}/history`)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (entries) => {
          if (current !== this.request) return;
          this.entries.set(entries ?? []);
          this.loading.set(false);
        },
        error: () => {
          if (current !== this.request) return;
          this.error.set('settingsRevision.history.unavailable');
          this.loading.set(false);
        },
      });
  }

  restore(id: number): void {
    const path = this.path();
    const revision = this.revision();
    if (!revision || !this.canWrite() || this.dirty()) return;

    this.confirm.run(
      {
        title: 'settingsRevision.history.restore',
        body: 'settingsRevision.history.confirm',
        confirmLabel: 'settingsRevision.history.restore',
        destructive: true,
      },
      () =>
        this.path() === path && this.revision() === revision && this.canWrite() && !this.dirty()
          ? this.api.post(
              `${path}/history/${id}/restore`,
              undefined,
              settingsWriteOptions(revision),
            )
          : EMPTY,
      {
        success: 'settingsRevision.history.restored',
        onSuccess: () => {
          this.restored.emit();
          this.load();
        },
        onError: (error: ApiError) => {
          if (error.statusCode !== 409) return false;
          this.error.set('settingsRevision.conflict');
          return true;
        },
      },
    );
  }
}
