import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

@Component({
  selector: 'app-color-swatch',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="color-swatch" [class.color-swatch--invalid]="!valid()" [attr.dir]="'ltr'">
      <span class="color-swatch__sample" [style.background]="valid() ? code() : null"></span>
      <bdi>{{ code() }}</bdi>
    </span>
  `,
  styles: `
    :host {
      display: inline-flex;
      max-width: 100%;
    }

    .color-swatch {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      max-width: 100%;
      min-height: 32px;
      padding: 5px 10px;
      border: 1px solid var(--appBorderColor);
      border-radius: 8px;
      background-color: var(--appSurfaceColor);
      color: var(--blackColor);
      font-size: var(--cj-text-sm);
      font-weight: 500;
      line-height: 1.2;
      unicode-bidi: isolate;
    }

    .color-swatch__sample {
      width: 18px;
      height: 18px;
      flex: 0 0 18px;
      border: 1px solid rgba(0, 0, 0, 0.12);
      border-radius: 50%;
      background:
        linear-gradient(45deg, var(--appMutedFillColor) 25%, transparent 25%),
        linear-gradient(-45deg, var(--appMutedFillColor) 25%, transparent 25%),
        linear-gradient(45deg, transparent 75%, var(--appMutedFillColor) 75%),
        linear-gradient(-45deg, transparent 75%, var(--appMutedFillColor) 75%);
      background-color: var(--appOnPrimaryColor);
      background-position:
        0 0,
        0 6px,
        6px -6px,
        -6px 0;
      background-size: 12px 12px;
    }

    .color-swatch--invalid {
      color: var(--dangerColor);
    }

    :host-context(body.dark-theme) .color-swatch {
      background-color: var(--appElevatedSurfaceColor);
      border-color: var(--appBorderColor);
      color: var(--appHeadingColor);
    }

    :host-context(body.dark-theme) .color-swatch__sample {
      border-color: var(--appBorderColor);
    }
  `,
})
export class ColorSwatchComponent {
  readonly code = input.required<string>();
  readonly valid = computed(() => /^#(?:[0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(this.code()));
}
