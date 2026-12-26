import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';

export interface StatusTimelineEntry {
  id: number | string;
  from?: number | string | null;
  to: number | string;
  fromLabel?: string | null;
  toLabel?: string | null;
  at?: string | null;
  note?: string | null;
}

/** Admin status-history presentation, using Tenant's shared enum colour mapping. */
@Component({
  selector: 'app-status-timeline',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [StatusChipComponent, LocalDateTimePipe],
  template: `
    @if (!entries().length) {
      <p class="app-field-hint">{{ emptyLabel() }}</p>
    } @else {
      <ol class="app-status-timeline">
        @for (entry of entries(); track entry.id) {
          <li [attr.data-testid]="testPrefix() + entry.id">
            <div class="app-status-timeline__transition">
              @if (entry.from !== null && entry.from !== undefined) {
                <app-status-chip
                  [enumName]="enumName()"
                  [value]="entry.from"
                  [labelMap]="labelMap()"
                  [displayLabel]="entry.fromLabel ?? null"
                />
                <i class="ri-arrow-right-line icon-directional" aria-hidden="true"></i>
              }
              <app-status-chip
                [enumName]="enumName()"
                [value]="entry.to"
                [labelMap]="labelMap()"
                [displayLabel]="entry.toLabel ?? null"
              />
            </div>
            @if (entry.at) {
              <time [attr.datetime]="entry.at" [title]="entry.at | localDateTime">{{
                entry.at | localDateTime
              }}</time>
            }
            @if (entry.note) {
              <p dir="auto">{{ entry.note }}</p>
            }
          </li>
        }
      </ol>
    }
  `,
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
    }
    .app-status-timeline {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    li {
      position: relative;
      padding-inline-start: var(--appSpace5);
      padding-block-end: var(--appSpace5);
    }
    li::before {
      content: '';
      position: absolute;
      inset-inline-start: var(--appSpace1);
      inset-block: var(--appSpace3) 0;
      border-inline-start: var(--appHairlineWidth) solid var(--appBorderColor);
    }
    li::after {
      content: '';
      position: absolute;
      inset-inline-start: 0;
      inset-block-start: var(--appSpace2);
      inline-size: var(--appSpace2);
      block-size: var(--appSpace2);
      border-radius: 50%;
      background: var(--appMutedTextColor);
    }
    li:last-child {
      padding-block-end: 0;
    }
    li:last-child::before {
      display: none;
    }
    .app-status-timeline__transition {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--appSpace2);
    }
    time {
      display: block;
      margin-block-start: var(--appSpace1);
      color: var(--appMutedTextColor);
      font: 400 var(--appTextMeta)/1.6 var(--fontFamily);
    }
    p {
      margin-block: var(--appSpace2) 0;
      overflow-wrap: anywhere;
    }
    :host-context([dir='rtl']) .icon-directional {
      transform: scaleX(-1);
    }
  `,
})
export class StatusTimelineComponent {
  readonly entries = input<readonly StatusTimelineEntry[]>([]);
  readonly enumName = input('');
  readonly labelMap = input<Readonly<Record<string | number, string>>>({});
  readonly emptyLabel = input('');
  readonly testPrefix = input('history-');
}
