import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { TranslatePipe } from '@ngx-translate/core';

import { ApiError } from '@core/models/api-error.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { TenantAdmin } from '@domain/models/tenant-admin.model';
import { TenantBranchesApiService } from '@features/tenant-branches/services/tenant-branches-api.service';
import { EntitySelectComponent, EntitySelectSource } from '@shared/components/entity-select/entity-select.component';

@Component({
  selector: 'app-staff-branch-access-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EntitySelectComponent, MatButtonModule, MatDialogModule,
    ReactiveFormsModule, TranslatePipe],
  template: `
    <div class="create-dialog-box app-dialog">
      <h2 mat-dialog-title>{{ 'tenantAdmins.branchAccess.title' | translate }}</h2>
      <div mat-dialog-content>
        @if (error(); as message) { <p role="alert">{{ message | translate }}</p> }
        @if (loaded()) {
          <p>{{ admin.name }}</p>
          <label class="d-block mb-12">
            <input #restrictedToggle type="checkbox" [checked]="restricted()" [disabled]="saving()"
              (change)="restricted.set(restrictedToggle.checked)">
            {{ 'tenantAdmins.branchAccess.restrict' | translate }}
          </label>
          @if (restricted()) {
            <app-entity-select [formControl]="branchControl" [source]="branchSource"
              [label]="'tenantAdmins.branchAccess.add' | translate"
              (selectedOptionChange)="add($event)" />
            <ul>
              @for (branch of selected(); track branch.id) {
                <li>
                  {{ branch.name }}
                  <button mat-button type="button" [disabled]="saving()" (click)="remove(branch.id)"
                    [attr.aria-label]="'tenantAdmins.branchAccess.remove' | translate: { name: branch.name }">
                    {{ 'tenantAdmins.branchAccess.removeAction' | translate }}
                  </button>
                </li>
              }
            </ul>
          }
        } @else if (!error()) {
          <p role="status">{{ 'tenantAdmins.detail.loading' | translate }}</p>
        }
      </div>
      <mat-dialog-actions align="end">
        <button mat-button type="button" (click)="dialog.close(false)">{{ 'dialog.cancel' | translate }}</button>
        <button mat-flat-button type="button" [disabled]="!loaded() || saving() || (restricted() && !selected().length)"
          (click)="save()">{{ 'tenantAdmins.actions.save' | translate }}</button>
      </mat-dialog-actions>
    </div>
  `,
})
export class StaffBranchAccessDialogComponent {
  readonly admin = inject<TenantAdmin>(MAT_DIALOG_DATA);
  readonly dialog = inject(MatDialogRef<StaffBranchAccessDialogComponent, boolean>);
  private readonly api = inject(TenantBranchesApiService);
  private readonly destroyRef = inject(DestroyRef);
  readonly branchControl = new FormControl<number | null>(null);
  readonly branchSource: EntitySelectSource = (query) => this.api.optionsSource(query);
  readonly selected = signal<DropdownOption[]>([]);
  readonly restricted = signal(false);
  readonly loaded = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  constructor() {
    this.api.staffAccess(this.admin.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (access) => {
        if (!access) {
          this.error.set('errors.generic');
          return;
        }
        this.restricted.set(access.restricted);
        this.selected.set(access.branch_ids.map((id) => ({ id, name: `#${id}` })));
        this.loaded.set(true);
      },
      error: (failure: ApiError) => this.error.set(failure.message || 'errors.generic'),
    });
  }

  add(option: DropdownOption | null): void {
    if (!option) return;
    this.selected.update((selected) => [...selected.filter(({ id }) => id !== option.id), option]);
    this.branchControl.setValue(null);
  }

  remove(id: number): void {
    this.selected.update((selected) => selected.filter((branch) => branch.id !== id));
  }

  save(): void {
    const restricted = this.restricted();
    const branchIds = restricted ? this.selected().map(({ id }) => id) : [];
    if (!this.loaded() || this.saving() || (restricted && !branchIds.length)) return;
    this.error.set(null);
    this.saving.set(true);
    this.api.updateStaffAccess(this.admin.id, { restricted, branch_ids: branchIds })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => this.dialog.close(true),
        error: (failure: ApiError) => {
          this.saving.set(false);
          this.error.set(failure.message || 'errors.generic');
        },
      });
  }
}
