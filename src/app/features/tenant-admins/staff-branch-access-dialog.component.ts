import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { TranslatePipe } from '@ngx-translate/core';

import { AlertComponent } from '@shared/components/alert/alert.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { ApiError } from '@core/models/api-error.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { TenantAdmin } from '@domain/models/tenant-admin.model';
import { TenantBranchesApiService } from '@features/tenant-branches/services/tenant-branches-api.service';
import { EntitySelectComponent, EntitySelectSource } from '@shared/components/entity-select/entity-select.component';

@Component({
  selector: 'app-staff-branch-access-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AlertComponent,
    EntitySelectComponent,
    LoadingBlockComponent,
    MatButtonModule,
    MatDialogModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  template: `
    <div class="create-dialog-box app-dialog">
      <h2 mat-dialog-title>{{ 'tenantAdmins.branchAccess.title' | translate }}</h2>
      <div mat-dialog-content>
        @if (error(); as message) { <app-alert tone="danger"><bdi>{{ message | translate }}</bdi></app-alert> }
        @if (loaded()) {
          <p class="app-dialog__lede"><bdi>{{ admin.name }}</bdi></p>
          <label class="d-block mb-12">
            <input #restrictedToggle type="checkbox" [checked]="restricted()" [disabled]="saving()"
              (change)="restricted.set(restrictedToggle.checked)">
            {{ 'tenantAdmins.branchAccess.restrict' | translate }}
          </label>
          @if (restricted()) {
            <app-entity-select [formControl]="branchControl" [source]="branchSource"
              [label]="'tenantAdmins.branchAccess.add' | translate"
              (selectedOptionChange)="add($event)" />
            <ul class="staff-branch-list" role="list">
              @for (branch of selected(); track branch.id) {
                <li>
                  <bdi>{{ branch.name }}</bdi>
                  <button mat-button type="button" [disabled]="saving()" (click)="remove(branch.id)"
                    [attr.aria-label]="'tenantAdmins.branchAccess.remove' | translate: { name: branch.name }">
                    {{ 'tenantAdmins.branchAccess.removeAction' | translate }}
                  </button>
                </li>
              }
            </ul>
          }
        } @else if (!error()) {
          <app-loading-block layout="form" [repeat]="3" [label]="'tenantAdmins.detail.loading' | translate" />
        }
      </div>
      <mat-dialog-actions align="end">
        <button mat-flat-button class="action-button action-button--secondary app-pressable gray" type="button" (click)="dialog.close(false)">{{ 'dialog.cancel' | translate }}</button>
        <button mat-flat-button class="action-button action-button--primary app-pressable tagus" type="button" [disabled]="!loaded() || saving() || (restricted() && !selected().length)"
          (click)="save()">{{ 'tenantAdmins.actions.save' | translate }}</button>
      </mat-dialog-actions>
    </div>
  `,
  styles: `
    .staff-branch-list {
      list-style: none;
      margin: var(--appContentGap) 0 0;
      padding: 0;
    }

    .staff-branch-list li {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--appSpace3);
      padding-block: var(--appSpace2);
      border-block-end: 1px solid var(--appBorderColor);
      overflow-wrap: anywhere;
    }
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
