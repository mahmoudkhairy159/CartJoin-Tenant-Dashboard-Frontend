import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';

/** Isolates interpolated values without treating translations or record names as HTML. */
@Component({
  selector: 'app-bidi-translate',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (part of parts(); track $index) {
      @if (part.isolate) {
        <bdi dir="auto">{{ part.text }}</bdi>
      } @else {
        <ng-container>{{ part.text }}</ng-container>
      }
    }
  `,
})
export class BidiTranslateComponent {
  private readonly i18n = inject(I18nService);
  readonly key = input.required<string>();
  readonly params = input<Record<string, unknown> | undefined>();

  protected readonly parts = translatedComputed(() => {
    const entries = Object.entries(this.params() ?? {});
    const markers = Object.fromEntries(
      entries.map(([key], index) => [key, `\uE000${index}\uE001`]),
    );
    return this.i18n
      .instant(this.key(), markers)
      .split(/(\uE000\d+\uE001)/)
      .map((text) => {
        const marker = /^\uE000(\d+)\uE001$/.exec(text);
        return marker
          ? { text: String(entries[Number(marker[1])]?.[1] ?? ''), isolate: true }
          : { text, isolate: false };
      });
  });
}
