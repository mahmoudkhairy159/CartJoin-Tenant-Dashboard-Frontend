import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import {
  ENTITY_DESTINATIONS,
  EntityId,
  EntityType,
  entityCommands,
} from '@shared/utils/entity-destinations';

/** Tagus table/detail text link, preserving content when the target is unavailable. */
@Component({
  selector: 'app-entity-link',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, NgTemplateOutlet],
  template: `
    <ng-template #content><ng-content /></ng-template>
    @if (commands(); as target) {
      <a class="main-color" [routerLink]="target" (click)="$event.stopPropagation()"
        ><ng-container [ngTemplateOutlet]="content"
      /></a>
    } @else {
      <ng-container [ngTemplateOutlet]="content" />
    }
  `,
})
export class EntityLinkComponent {
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  readonly type = input.required<EntityType>();
  readonly id = input<EntityId | null | undefined>(null);
  readonly commands = computed(() =>
    this.permissions.has(
      this.session.tenantAdmin()?.role,
      ENTITY_DESTINATIONS[this.type()].permission,
    )
      ? entityCommands(this.type(), this.id())
      : null,
  );
}
