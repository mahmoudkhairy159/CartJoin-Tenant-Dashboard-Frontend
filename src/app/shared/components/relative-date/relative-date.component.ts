import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { formatBackendUtcDateTime, normalizeBackendUtc } from '@shared/pipes/local-date-time.pipe';

/** Relative display for instants; the full absolute value remains available to every input mode. */
@Component({
  selector: 'app-relative-date',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [],
  template: `
    @if (dateTime(); as dateTime) {
      <!-- Exact value stays visible (touch, print, audit); relative text is secondary. -->
      <time [attr.datetime]="dateTime" [attr.title]="fullAbsolute()"
        ><bdi dir="auto">{{ absolute() }}</bdi></time
      >
      @if (!calendarOnly()) {
        <span class="app-relative-date__relative"
          ><bdi dir="auto">{{ display() }}</bdi></span
        >
      }
    } @else {
      <bdi dir="auto">{{ empty() }}</bdi>
    }
  `,
  styles: `
    :host {
      display: inline-grid;
      max-inline-size: 100%;
      min-inline-size: 0;
      gap: var(--appSpace1);
      font-family: var(--fontFamily);
      font-size: var(--appTextBody);
      font-weight: 400;
      line-height: 1.5;
      vertical-align: top;
    }
    time,
    .app-relative-date__relative {
      min-inline-size: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      overflow-wrap: normal;
      word-break: normal;
    }
    bdi {
      font-family: inherit;
    }
    .app-relative-date__relative {
      color: var(--appMutedTextColor, var(--appTextColor));
      font-size: var(--appTextMeta);
    }
  `,
})
export class RelativeDateComponent {
  readonly value = input<string | number | Date | null | undefined>(null);
  readonly empty = input('—');
  /** Override when several fields should share one reference instant, or in tests. */
  readonly referenceTime = input(Date.now());
  private readonly i18n = inject(I18nService);
  readonly calendarOnly = computed(() => {
    const value = this.value();
    return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim());
  });
  readonly dateTime = computed(() => {
    const value = this.value();
    if (value === null || value === undefined || value === '') return null;
    const normalized = normalizeBackendUtc(value);
    const date = new Date(normalized);
    if (!Number.isFinite(date.getTime())) return null;
    if (this.calendarOnly()) {
      const day = String(normalized);
      return date.toISOString().slice(0, 10) === day ? day : null;
    }
    return date.toISOString();
  });
  readonly absolute = computed(() =>
    this.dateTime()
      ? formatBackendUtcDateTime(
          this.value(),
          this.i18n.language(),
          this.calendarOnly() ? 'longDate' : 'medium',
          this.empty(),
        )
      : this.empty(),
  );
  /** Long form (weekday + zone) for the hover title only; too long to show inline. */
  readonly fullAbsolute = computed(() =>
    this.dateTime()
      ? formatBackendUtcDateTime(
          this.value(),
          this.i18n.language(),
          this.calendarOnly() ? 'fullDate' : 'full',
          this.empty(),
        )
      : null,
  );
  readonly display = computed(() => {
    const value = this.dateTime();
    if (!value) return this.empty();
    if (this.calendarOnly()) return this.absolute();
    const seconds = (new Date(value).getTime() - this.referenceTime()) / 1000;
    const units: readonly [Intl.RelativeTimeFormatUnit, number][] = [
      ['year', 31536000],
      ['month', 2592000],
      ['week', 604800],
      ['day', 86400],
      ['hour', 3600],
      ['minute', 60],
      ['second', 1],
    ];
    const [unit, size] =
      units.find(([, size]) => Math.abs(seconds) >= size) ?? (['second', 1] as const);
    return new Intl.RelativeTimeFormat(this.i18n.language(), { numeric: 'auto' }).format(
      Math.round(seconds / size),
      unit,
    );
  });
}
