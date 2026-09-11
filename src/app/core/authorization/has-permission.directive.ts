import { Directive, TemplateRef, ViewContainerRef, effect, inject, input } from '@angular/core';

import { PermissionInput, PermissionService } from './permission.service';
import { SessionStore } from '@core/auth/session.store';

@Directive({
  selector: '[appHasPermission]',
  standalone: true,
})
export class HasPermissionDirective {
  readonly appHasPermission = input<PermissionInput>(undefined);

  private readonly templateRef = inject(TemplateRef<unknown>);
  private readonly viewContainer = inject(ViewContainerRef);
  private readonly permissionService = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private hasView = false;

  constructor() {
    effect(() => {
      const role = this.session.tenantAdmin()?.role ?? null;
      const canShow = this.permissionService.hasAny(role, this.appHasPermission());

      if (canShow && !this.hasView) {
        this.viewContainer.createEmbeddedView(this.templateRef);
        this.hasView = true;
      }

      if (!canShow && this.hasView) {
        this.viewContainer.clear();
        this.hasView = false;
      }
    });
  }
}
