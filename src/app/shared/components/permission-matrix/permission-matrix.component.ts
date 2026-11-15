import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatExpansionModule } from '@angular/material/expansion';

import { PermissionGroupView } from '@domain/models/permission-catalogue.model';

@Component({
  selector: 'app-permission-matrix',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatCheckboxModule, MatExpansionModule],
  template: `
    <mat-accordion class="permission-matrix" [class.permission-matrix--readonly]="readOnly()" multi>
      @for (group of groups(); track group.slug) {
        <mat-expansion-panel [expanded]="$first">
          <mat-expansion-panel-header>
            <mat-panel-title>{{ group.label }}</mat-panel-title>
            <mat-panel-description
              >{{ selectedCount(group) }} / {{ group.permissions.length }}</mat-panel-description
            >
          </mat-expansion-panel-header>

          <div class="permission-matrix__group-actions">
            <!-- aria-label carries the group name: every group renders the
                 same visible "Select all" text, so the visible label alone
                 cannot tell screen-reader users which group it toggles. -->
            <mat-checkbox
              [checked]="isGroupChecked(group)"
              [indeterminate]="isGroupIndeterminate(group)"
              [disabled]="readOnly()"
              [aria-label]="selectAllLabel() + ' — ' + group.label"
              (change)="toggleGroup(group, $event.checked)"
            >
              {{ selectAllLabel() }}
            </mat-checkbox>
          </div>

          <div class="permission-matrix__permissions">
            @for (permission of group.permissions; track permission.key) {
              <mat-checkbox
                [checked]="isSelected(permission.key)"
                [disabled]="readOnly()"
                (change)="togglePermission(permission.key, $event.checked)"
              >
                {{ permission.label }}
              </mat-checkbox>
            }
          </div>
        </mat-expansion-panel>
      }

      @if (unknownSelectedKeys().length > 0) {
        <mat-expansion-panel [expanded]="groups().length === 0">
          <mat-expansion-panel-header>
            <mat-panel-title>{{ unknownGroupLabel() }}</mat-panel-title>
            <mat-panel-description>{{ unknownSelectedKeys().length }}</mat-panel-description>
          </mat-expansion-panel-header>

          <div class="permission-matrix__permissions">
            @for (key of unknownSelectedKeys(); track key) {
              <mat-checkbox
                [checked]="true"
                [disabled]="readOnly()"
                (change)="togglePermission(key, $event.checked)"
              >
                {{ key }}
              </mat-checkbox>
            }
          </div>
        </mat-expansion-panel>
      }
    </mat-accordion>
  `,
  styles: `
    /* No Tagus equivalent (plan §8.5): composed from Tagus card tokens and the
       globally styled mat-checkbox / mat-expansion-panel primitives. */
    :host {
      display: block;
      min-inline-size: 0;
      max-inline-size: 100%;
    }
    .permission-matrix {
      display: grid;
      gap: 12px;
    }

    .permission-matrix__group-actions {
      padding-block-end: 12px;
      border-block-end: 1px solid var(--appBorderColor);
      margin-block-end: 12px;
    }

    .permission-matrix__permissions {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
    }

    mat-expansion-panel {
      border: 1px solid var(--appBorderColor);
      border-radius: 12px;
      box-shadow: none;
    }

    .permission-matrix mat-panel-description {
      color: var(--paragraphColor);
    }

    .permission-matrix__permissions > * {
      min-inline-size: 0;
    }
    .permission-matrix mat-panel-title {
      min-inline-size: 0;
      overflow-wrap: anywhere;
    }
    .permission-matrix mat-panel-description {
      flex: 0 0 auto;
      margin-inline: 12px;
    }
    @media (max-width: 575px) {
      .permission-matrix__permissions {
        grid-template-columns: minmax(0, 1fr);
      }
    }
    :host-context(body.dark-theme) {
      .permission-matrix__group-actions {
        border-bottom-color: var(--appBorderColor);
      }

      mat-expansion-panel {
        border-color: var(--appBorderColor);
        background-color: var(--appSurfaceColor);
      }
    }
  `,
})
export class PermissionMatrixComponent {
  readonly groups = input<readonly PermissionGroupView[]>([]);
  readonly selectedKeys = input<readonly string[]>([]);
  readonly selectAllLabel = input.required<string>();
  readonly unknownGroupLabel = input.required<string>();
  readonly readOnly = input(false);
  readonly selectionChange = output<readonly string[]>();

  private readonly selectedSet = computed(() => new Set(this.selectedKeys()));
  private readonly knownKeys = computed(() => {
    const keys = new Set<string>();
    this.groups().forEach((group) => {
      group.permissions.forEach((permission) => keys.add(permission.key));
    });
    return keys;
  });

  readonly unknownSelectedKeys = computed(() =>
    distinctKeys(this.selectedKeys()).filter((key) => !this.knownKeys().has(key)),
  );

  isSelected(key: string): boolean {
    return this.selectedSet().has(key);
  }

  isGroupChecked(group: PermissionGroupView): boolean {
    return (
      group.permissions.length > 0 &&
      group.permissions.every((permission) => this.isSelected(permission.key))
    );
  }

  isGroupIndeterminate(group: PermissionGroupView): boolean {
    const selectedCount = this.selectedCount(group);
    return selectedCount > 0 && selectedCount < group.permissions.length;
  }

  selectedCount(group: PermissionGroupView): number {
    return group.permissions.filter((permission) => this.isSelected(permission.key)).length;
  }

  togglePermission(key: string, checked: boolean): void {
    if (this.readOnly()) return;
    const keys = distinctKeys(this.selectedKeys());
    const next = checked ? addKey(keys, key) : keys.filter((selectedKey) => selectedKey !== key);
    this.selectionChange.emit(next);
  }

  toggleGroup(group: PermissionGroupView, checked: boolean): void {
    if (this.readOnly()) return;
    const keys = distinctKeys(this.selectedKeys());
    const groupKeys = group.permissions.map((permission) => permission.key);
    const next = checked
      ? distinctKeys([...keys, ...groupKeys])
      : keys.filter((selectedKey) => !groupKeys.includes(selectedKey));

    this.selectionChange.emit(next);
  }
}

function addKey(keys: readonly string[], key: string): readonly string[] {
  return keys.includes(key) ? keys : [...keys, key];
}

function distinctKeys(keys: readonly string[]): string[] {
  return Array.from(new Set(keys));
}
