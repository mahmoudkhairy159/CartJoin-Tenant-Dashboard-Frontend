import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { ApiError } from '@core/models/api-error.model';
import { BranchLifecyclePreview, BranchWorkingHours, TenantBranch } from '@domain/models/tenant-branch.model';
import { TenantBranchesApiService } from './services/tenant-branches-api.service';

@Component({
  selector: 'app-branch-operations-dialog',
  imports: [AlertComponent, LoadingBlockComponent, MatButtonModule, MatDialogModule, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="create-dialog-box app-dialog">
      <h2 mat-dialog-title>{{ 'tenantBranches.operations.title' | translate }}</h2>
      <div mat-dialog-content>
        @if (error(); as message) {
          <app-alert tone="danger"><bdi>{{ message | translate }}</bdi></app-alert>
        }
        @if (preview()) {
          <div class="tagus-form-group">
            <label for="branch-operating-status">{{ 'tenantBranches.operations.status' | translate }}</label>
            <select #statusInput id="branch-operating-status" class="input-control" [value]="status()"
              [disabled]="saving()" (change)="status.set(+statusInput.value)">
              @for (option of choices(); track option.status) {
                <option [value]="option.status" [selected]="option.status === status()">{{ option.label }}</option>
              }
            </select>
          </div>

          @if (branch.is_default) {
            <p>{{ 'tenantBranches.operations.defaultCurrent' | translate }}</p>
          } @else {
            <label class="d-block mb-8">
              <input type="checkbox" [checked]="makeDefault()" [disabled]="saving()"
                (change)="makeDefault.set($any($event.target).checked)">
              {{ 'tenantBranches.operations.setDefault' | translate }}
            </label>
          }
          <label class="d-block mb-12">
            <input type="checkbox" [checked]="pickup()" [disabled]="saving()"
              (change)="pickup.set($any($event.target).checked)">
            {{ 'tenantBranches.operations.pickup' | translate }}
          </label>

          @if (blockers().length) {
            <p>{{ 'tenantBranches.operations.dependencies' | translate }}</p>
            <ul>
              @for (blocker of blockers(); track blocker) {
                <li>{{ ('tenantBranches.operations.blockers.' + blocker) | translate }}</li>
              }
            </ul>
          }

          <div class="branch-hours">
            <table class="table" aria-describedby="branch-hours-help">
              <thead><tr>
                <th scope="col">{{ 'tenantBranches.operations.day' | translate }}</th>
                <th scope="col">{{ 'tenantBranches.operations.opens' | translate }}</th>
                <th scope="col">{{ 'tenantBranches.operations.closes' | translate }}</th>
              </tr></thead>
              <tbody>
                @for (hour of hours(); track hour.day) {
                  <tr>
                    <th scope="row">{{ weekday(hour.day) }}</th>
                    <td><input #opening type="time" class="input-control" [value]="hour.opens_at" [disabled]="saving()"
                      [attr.aria-label]="weekday(hour.day) + ' ' + ('tenantBranches.operations.opens' | translate)"
                      (input)="setHour(hour.day, 'opens_at', opening.value)"></td>
                    <td><input #closing type="time" class="input-control" [value]="hour.closes_at" [disabled]="saving()"
                      [attr.aria-label]="weekday(hour.day) + ' ' + ('tenantBranches.operations.closes' | translate)"
                      (input)="setHour(hour.day, 'closes_at', closing.value)"></td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <p id="branch-hours-help">{{ 'tenantBranches.operations.hoursHelp' | translate }}</p>
          <div class="tagus-form-group without-icon">
            <label for="branch-operations-reason">{{ 'tenantBranches.operations.reason' | translate }}</label>
            <textarea
              #note
              id="branch-operations-reason"
              class="input-control"
              rows="2"
              dir="auto"
              maxlength="500"
              required
              [disabled]="saving()"
              (input)="reason.set(note.value.trim())"
            ></textarea>
          </div>
        } @else if (!error()) {
          <app-loading-block layout="form" [repeat]="3" [label]="'tenantBranches.detail.loading' | translate" />
        }
      </div>
      <mat-dialog-actions align="end">
        <button mat-flat-button class="action-button action-button--secondary app-pressable gray" type="button" (click)="dialog.close(false)">{{ 'dialog.cancel' | translate }}</button>
        <button mat-flat-button class="action-button action-button--primary app-pressable tagus" type="button" [disabled]="!preview() || !validHours() || !reason() || saving()"
          (click)="save()">{{ 'tenantBranches.actions.save' | translate }}</button>
      </mat-dialog-actions>
    </div>
  `,
  styles: `
    .branch-hours {
      overflow-x: auto;
      margin-block: var(--appContentGap) var(--appSpace2);
    }

    .branch-hours table {
      inline-size: 100%;
      margin: 0;
      font-size: var(--appTextSmall);
    }

    .branch-hours :is(th, td) {
      padding: var(--appSpace1);
    }

    .branch-hours input {
      inline-size: 100%;
      min-inline-size: 6rem;
      block-size: var(--appSpace8);
      min-block-size: var(--appSpace8);
      padding-inline: var(--appSpace2);
      background: var(--appElevatedSurfaceColor);
      color: var(--appTextColor);
      border: 1px solid var(--appBorderColor);
      border-radius: var(--appRadiusControl);
      font: inherit;
      font-variant-numeric: tabular-nums;
    }
  `,
})
export class BranchOperationsDialogComponent {
  readonly branch = inject<TenantBranch>(MAT_DIALOG_DATA);
  readonly dialog = inject(MatDialogRef<BranchOperationsDialogComponent, boolean>);
  private readonly api = inject(TenantBranchesApiService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);

  readonly preview = signal<BranchLifecyclePreview | null>(null);
  readonly status = signal<number | null>(null);
  readonly makeDefault = signal(false);
  readonly pickup = signal(Boolean(this.branch.is_pickup_point));
  readonly reason = signal('');
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly hours = signal<BranchWorkingHours[]>(
    Array.from({ length: 7 }, (_, index) => this.branch.working_hours?.find((entry) => entry.day === index + 1)
      ?? { day: index + 1, opens_at: '', closes_at: '' }),
  );
  readonly validHours = computed(() => this.hours().every(({ opens_at, closes_at }) =>
    (!opens_at && !closes_at) || Boolean(opens_at && closes_at && opens_at < closes_at),
  ));
  readonly choices = computed(() => {
    const preview = this.preview();
    if (!preview) return [];
    return [
      { status: preview.status, label: preview.status_label },
      ...preview.allowed_transitions.filter((choice) => choice.status !== preview.status),
    ];
  });
  readonly blockers = computed(() => Object.entries(this.preview()?.dependencies ?? {})
    .filter(([, count]) => Boolean(count)).map(([name]) => name));

  constructor() {
    this.api.removalPreview(this.branch.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (preview) => {
        if (!preview) {
          this.error.set('errors.generic');
          return;
        }
        this.status.set(preview.status);
        this.preview.set(preview);
      },
      error: (failure: ApiError) => this.error.set(failure.message || 'errors.generic'),
    });
  }

  weekday(day: number): string {
    return new Intl.DateTimeFormat(this.i18n.language(), { weekday: 'long', timeZone: 'UTC' })
      .format(new Date(Date.UTC(2024, 0, day)));
  }

  setHour(day: number, key: 'opens_at' | 'closes_at', value: string): void {
    this.hours.update((hours) => hours.map((entry) => entry.day === day ? { ...entry, [key]: value } : entry));
  }

  save(): void {
    const status = this.status();
    if (status === null || !this.preview() || !this.reason() || !this.validHours() || this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    this.api.changeLifecycle(this.branch.id, {
      status,
      reason: this.reason(),
      ...(this.makeDefault() ? { is_default: true as const } : {}),
      is_pickup_point: this.pickup(),
      working_hours: this.hours().filter(({ opens_at }) => opens_at !== ''),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.dialog.close(true),
      error: (failure: ApiError) => {
        this.saving.set(false);
        this.error.set(failure.message || 'errors.generic');
      },
    });
  }
}
