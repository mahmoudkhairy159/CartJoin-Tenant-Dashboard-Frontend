import { NgClass, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { RouterLink } from '@angular/router';

/** Card-header / toolbar action look: primary = Create, secondary = Export/Import, danger = Delete and other destructive actions. */
export type ActionButtonVariant = 'primary' | 'secondary' | 'danger' | 'text';

/**
 * Shared Tagus toolbar action control. Primary matches products-list Create
 * (`.default-btn.tagus.small`); secondary matches the gray Export/Import pills;
 * danger uses Tagus pink (`var(--appNegativeColor)`) for destructive actions.
 * Renders as a button by default, or as a router link when `routerLink` is set,
 * so Create stays an `<a>` while Import/Export stay `<button>`s — one style API.
 */
@Component({
  selector: 'app-action-button',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatProgressSpinnerModule, NgClass, NgTemplateOutlet, RouterLink],
  host: {
    class: 'action-button-host',
  },
  template: `
    <!--
      One <ng-content> only. Content projection resolves once at creation, so a
      second copy inside the other @if branch would leave whichever branch
      renders with an empty label. The single declaration lives in a template
      that both branches stamp out.
    -->
    <ng-template #label>
      @if (loading()) {
        <mat-spinner class="action-button__spinner" diameter="16" aria-hidden="true" />
      } @else if (icon(); as iconClass) {
        <i [class]="iconClass" aria-hidden="true"></i>
      }
      <ng-content />
    </ng-template>

    @if (link(); as route) {
      <a
        mat-flat-button
        [ngClass]="buttonClass()"
        [routerLink]="route"
        [attr.data-testid]="testId() || null"
        [attr.aria-label]="ariaLabel() || null"
        [attr.aria-describedby]="ariaDescribedBy()"
        [attr.aria-disabled]="disabled() || null"
        [tabindex]="disabled() ? -1 : null"
        [class.is-disabled]="disabled()"
        (click)="onAnchorClick($event)"
      >
        <ng-container [ngTemplateOutlet]="label" />
      </a>
    } @else {
      <button
        mat-flat-button
        [ngClass]="buttonClass()"
        [type]="type()"
        [disabled]="disabled() || loading()"
        [attr.data-testid]="testId() || null"
        [attr.aria-label]="ariaLabel() || null"
        [attr.aria-describedby]="ariaDescribedBy()"
        [attr.aria-busy]="loading() || null"
        (click)="clicked.emit($event)"
      >
        <ng-container [ngTemplateOutlet]="label" />
      </button>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      vertical-align: middle;
    }

    :host .action-button__spinner {
      display: inline-block;
      margin-inline-end: 8px;
      vertical-align: middle;
      --mdc-circular-progress-active-indicator-color: currentColor;
    }

    :host a.action-button.is-disabled,
    :host a.action-button[aria-disabled='true'] {
      pointer-events: none;
      opacity: 0.55;
    }
  `,
})
export class ActionButtonComponent {
  readonly variant = input<ActionButtonVariant>('secondary');
  /** Remix Icon class, e.g. `ri-add-fill`. Omitted when empty. */
  readonly icon = input<string | null>(null);
  readonly type = input<'button' | 'submit' | 'reset'>('button');
  readonly disabled = input(false);
  /**
   * A request is in flight. Swaps the icon for a spinner, disables the button
   * and sets `aria-busy`, so a submit that takes a second reads as working
   * rather than as a button that did nothing.
   */
  readonly loading = input(false);
  readonly testId = input<string | null>(null);
  readonly ariaLabel = input<string | null>(null);
  readonly ariaDescribedBy = input<string | null>(null);
  /** When set, renders an `<a mat-flat-button>` with `routerLink` instead of a button. */
  readonly routerLink = input<string | readonly (string | number)[] | null>(null);

  readonly clicked = output<MouseEvent>();

  readonly link = computed(() => this.routerLink());

  readonly buttonClass = computed(() => {
    // `app-pressable` (styles/_motion.scss) gives both the <button> and the
    // <a routerLink> branch the same tactile scale-down on :active.
    const base = 'action-button app-pressable';
    switch (this.variant()) {
      case 'primary':
        return `${base} action-button--primary default-btn tagus small`;
      case 'text':
        return `${base} action-button--text`;
      case 'danger':
        return `${base} action-button--danger small`;
      default:
        return `${base} action-button--secondary gray small`;
    }
  });

  onAnchorClick(event: MouseEvent): void {
    if (this.disabled()) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    this.clicked.emit(event);
  }
}
