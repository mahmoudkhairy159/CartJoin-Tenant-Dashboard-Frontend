import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, of, tap } from 'rxjs';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { ApiError } from '@core/models/api-error.model';
import { Tenant } from '@domain/models/tenant.model';
import { WorkingHour } from '@domain/models/working-hours.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { WorkingHoursEditorComponent } from '@shared/components/working-hours-editor/working-hours-editor.component';
import { PageStatus } from '@shared/utils/page-status';
import { MyStoreApiService } from '../../services/my-store-api.service';

/**
 * The store's trading week.
 *
 * `POST /me/update-working-hours` **replaces the whole week** — the backend
 * does not merge, so all seven days travel on every save and a partial payload
 * silently deletes the rest. The notice above the editor says so, and the
 * confirm dialog says it again before the write.
 *
 * The read side is the surprise: `GET /me` loads `workingDays` and `dayOff`,
 * **not** `workingHours`. The two lists are complements — open days and closed
 * days — so the editor is seeded from their concatenation, sorted back into
 * week order. A component ported from the platform-admin dashboard reads
 * `working_hours` and would show an empty week on every store.
 */
@Component({
  selector: 'app-my-store-working-hours',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    ActionButtonComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    WorkingHoursEditorComponent,
  ],
  template: `
    @if (status() === 'loading') {
      <mat-card class="mb-25 tagus-card">
        <mat-card-content>
          <app-loading-block layout="cards" [label]="'myStore.detail.loading' | translate" />
        </mat-card-content>
      </mat-card>
    } @else if (status() === 'error') {
      <mat-card class="mb-25 tagus-card">
        <mat-card-content>
          <app-error-state
            [title]="'myStore.detail.error.title' | translate"
            [message]="errorMessage() | translate"
            [retryLabel]="'actions.retry' | translate"
            (retry)="reload()"
          />
        </mat-card-content>
      </mat-card>
    } @else if (tenant(); as current) {
      <mat-card class="mb-25 tagus-card">
        <mat-card-header class="border-bottom">
          <h5 class="mb-0">{{ 'myStore.workingHours.title' | translate }}</h5>
        </mat-card-header>
        <mat-card-content>
          <div
            class="alert alert-warning mb-25"
            role="status"
            data-testid="working-hours-replace-notice"
          >
            {{ 'myStore.workingHours.replaceNotice' | translate }}
          </div>

          <p class="muted-color mb-20">
            <bdi dir="auto">{{ current.name }}</bdi>
          </p>

          @if (week().length === 0) {
            <div class="mb-20" data-testid="working-hours-never-configured">
              <app-empty-state
                icon="ri-time-line"
                [title]="'myStore.workingHours.notConfigured.title' | translate"
                [description]="'myStore.workingHours.notConfigured.description' | translate"
              />
            </div>
          }

          <app-working-hours-editor [initialDays]="week()" />

          <div class="d-flex flex-wrap gap-2 mt-25">
            <app-action-button
              variant="primary"
              icon="ri-save-line"
              testId="save-working-hours"
              [disabled]="!editor()?.isValid()"
              (clicked)="confirmSave()"
            >
              {{ 'myStore.workingHours.actions.save' | translate }}
            </app-action-button>
            <a mat-button routerLink="/my-store">
              {{ 'myStore.workingHours.actions.cancel' | translate }}
            </a>
          </div>
        </mat-card-content>
      </mat-card>
    }
  `,
})
export class MyStoreWorkingHoursComponent implements CanLeaveWithUnsavedChanges {
  readonly editor = viewChild(WorkingHoursEditorComponent);

  private readonly api = inject(MyStoreApiService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirm = createConfirmAction();
  private saved = false;

  readonly status = signal<PageStatus>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly tenant = signal<Tenant | null>(null);

  /**
   * The full week, rebuilt from the two complementary lists the show endpoint
   * returns and sorted by the backend's own day numbering (Sunday = 1 through
   * Saturday = 7) rather than left in load order, which would interleave open
   * and closed days arbitrarily.
   */
  readonly week = signal<readonly WorkingHour[]>([]);

  constructor() {
    this.load();
  }

  hasUnsavedChanges(): boolean {
    if (this.saved) {
      return false;
    }
    return this.editor()?.dirty() ?? false;
  }

  reload(): void {
    this.load();
  }

  confirmSave(): void {
    const editor = this.editor();
    if (!editor || !editor.isValid()) {
      return;
    }

    const payload = { working_days: editor.toWorkingDays() };
    this.confirm.run(
      {
        title: 'myStore.workingHours.confirmSave.title',
        body: 'myStore.workingHours.confirmSave.body',
        confirmLabel: 'myStore.workingHours.actions.save',
      },
      () => this.api.updateWorkingHours(payload),
      {
        success: 'myStore.workingHours.saved',
        onSuccess: () => {
          this.saved = true;
          void this.router.navigate(['/my-store']);
        },
      },
    );
  }

  private load(): void {
    this.status.set('loading');

    this.api
      .show()
      .pipe(
        tap((tenant) => {
          if (!tenant) {
            // There is no "not found" for a singleton: the store is whoever is
            // signed in. An empty body is a server fault, not a missing record.
            this.errorMessage.set('errors.generic');
            this.status.set('error');
            return;
          }
          this.tenant.set(tenant);
          this.week.set(mergeWeek(tenant));
          this.status.set('ready');
        }),
        catchError((error: ApiError) => {
          this.errorMessage.set(error.message || 'errors.generic');
          this.status.set('error');
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }
}

/** Open days plus closed days, in `WeekDay` order (Sunday = 1 … Saturday = 7). */
function mergeWeek(tenant: Tenant): readonly WorkingHour[] {
  return [...(tenant.working_days ?? []), ...(tenant.day_off ?? [])].sort(
    (left, right) => left.day - right.day,
  );
}
