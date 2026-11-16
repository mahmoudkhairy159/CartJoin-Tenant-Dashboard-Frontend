import {
  ChangeDetectionStrategy,
  Component,
  LOCALE_ID,
  computed,
  inject,
  input,
} from '@angular/core';
import { DateRangeValue, dateRangeTitle, formatDateRange } from '@shared/utils/date-range';

@Component({
  selector: 'app-date-range',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<bdi [title]="title()">{{ label() ?? range() }}</bdi>`,
  styles: `
    :host {
      display: inline-block;
      max-inline-size: 100%;
      font-family: var(--fontFamily);
      font-weight: 400;
      vertical-align: bottom;
    }
    bdi {
      display: block;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      overflow-wrap: normal;
      word-break: normal;
    }
  `,
})
export class DateRangeComponent {
  private readonly locale = inject(LOCALE_ID);
  readonly start = input<DateRangeValue>();
  readonly end = input<DateRangeValue>();
  readonly empty = input('—');
  /** Optional localized copy for open-ended windows (e.g. "Until …"). */
  readonly label = input<string>();
  readonly range = computed(() =>
    formatDateRange(this.start(), this.end(), this.locale, this.empty()),
  );
  readonly title = computed(() =>
    dateRangeTitle(this.start(), this.end(), this.locale, this.empty()),
  );
}
