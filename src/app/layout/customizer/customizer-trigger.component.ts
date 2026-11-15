import { ChangeDetectionStrategy, Component, ElementRef, inject, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { TranslatePipe } from '@ngx-translate/core';

import { CustomizerStateService } from './customizer-state.service';

@Component({
  selector: 'app-customizer-trigger',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [TranslatePipe, MatButtonModule],
  template: `
    <button
      #trigger
      type="button"
      mat-icon-button
      class="btn p-0 border-none settings-btn"
      [class.active]="customizer.open()"
      [attr.aria-expanded]="customizer.open()"
      aria-controls="app-customizer-panel"
      [attr.aria-label]="'nav.appearance' | translate"
      (click)="customizer.toggle(triggerElement().nativeElement)"
    >
      <i class="ri-settings-3-line" aria-hidden="true"></i>
    </button>
  `,
  styles: `
    :host {
      display: flex;
    }
    .settings-btn {
      position: relative;
      inline-size: var(--appTouchTarget);
      block-size: var(--appTouchTarget);
      border-radius: var(--appRadiusControl);
      color: var(--appTextColor);
      background: transparent;
      box-shadow: none;
      i {
        font-size: var(--appIconSize);
      }
    }
  `,
})
export class CustomizerTriggerComponent {
  readonly customizer = inject(CustomizerStateService);
  protected readonly triggerElement = viewChild.required('trigger', {
    read: ElementRef<HTMLElement>,
  });
}
