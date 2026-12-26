import { MatMenuModule, MatMenuPanel } from '@angular/material/menu';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';

/**
 * One action inside a table's Actions column. Every list renders its row
 * actions through this component so the whole dashboard has a single
 * quiet icon, tooltip and focus target.
 *
 * Navigation mode: bind `link` (routerLink value — string or array).
 * Button mode: omit `link` and listen to `clicked` (e.g. "mark as read");
 * `disabled` then applies to the button.
 *
 * `label` is an already-translated string — callers resolve their own key so
 * feature copy (with interpolation params) stays where it is today.
 */
@Component({
  selector: 'app-row-action',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatTooltipModule, MatMenuModule, RouterLink],
  template: `
    @if (href(); as url) {
      <a
        mat-icon-button
        class="row-action"
        [href]="url"
        [target]="target()"
        rel="noopener noreferrer"
        [attr.data-testid]="testId() || null"
        [attr.aria-label]="ariaLabel() || label()"
        [matTooltip]="label()"
        ><i [class]="icon()" aria-hidden="true"></i
      ></a>
    } @else if (link(); as target) {
      <a
        mat-icon-button
        class="row-action"
        [routerLink]="target"
        [attr.data-testid]="testId() || null"
        [attr.aria-label]="ariaLabel() || label()"
        [matTooltip]="label()"
      >
        <i [class]="icon()" aria-hidden="true"></i>
      </a>
    } @else if (menu(); as panel) {
      <button
        mat-icon-button
        class="row-action"
        type="button"
        [matMenuTriggerFor]="panel"
        [disabled]="disabled()"
        [attr.data-testid]="testId() || null"
        [attr.aria-label]="ariaLabel() || label()"
        [matTooltip]="label()"
      >
        <i [class]="icon()" aria-hidden="true"></i>
      </button>
    } @else {
      <button
        mat-icon-button
        class="row-action"
        type="button"
        [disabled]="disabled()"
        [attr.data-testid]="testId() || null"
        [attr.aria-label]="ariaLabel() || label()"
        [matTooltip]="label()"
        (click)="clicked.emit($event)"
      >
        <i [class]="icon()" aria-hidden="true"></i>
      </button>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
    }
    .row-action {
      box-sizing: border-box;
      display: inline-grid;
      place-items: center;
      inline-size: var(--appTouchTarget);
      block-size: var(--appTouchTarget);
      padding: 0;
      border-radius: var(--appRadiusControl);
      color: var(--appMutedTextColor);
      background: transparent;
    }
    .row-action:hover {
      color: var(--appHeadingColor);
      background: var(--appHoverSurfaceColor);
    }
    .row-action:focus-visible {
      outline: var(--appFocusRingWidth) solid var(--appFocusRingColor);
      outline-offset: 0;
    }
    i {
      font-size: var(--appSpace4);
      line-height: 1;
    }
  `,
})
export class RowActionComponent {
  /** routerLink value; omit to render a plain action button. */
  readonly href = input<string | null>(null);
  readonly target = input('_self');
  readonly menu = input<MatMenuPanel | null>(null);
  readonly link = input<string | readonly unknown[] | undefined>(undefined);
  /** Already-translated label. */
  readonly label = input.required<string>();
  readonly icon = input('ri-eye-line');
  readonly testId = input<string | null>(null);
  /** Screen-reader-only context beyond the visible label (e.g. a record number). */
  readonly ariaLabel = input<string | null>(null);
  readonly disabled = input(false);
  readonly clicked = output<MouseEvent>();
}
