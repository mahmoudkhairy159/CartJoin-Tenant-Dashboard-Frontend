import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterEveryRender,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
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
  host: { '[class.app-entity-link--unnamed]': 'isUnnamedReference()' },
  imports: [RouterLink, NgTemplateOutlet],
  template: `
    <ng-template #content><ng-content /></ng-template>
    <ng-template #label>
      @if (name() !== undefined) {
        <bdi>{{ name()?.trim() || (id() != null ? '#' + id() : '—') }}</bdi>
      } @else {
        <ng-container [ngTemplateOutlet]="content" />
      }
    </ng-template>
    @if (commands(); as target) {
      <a
        #text
        class="app-entity-link"
        [routerLink]="target"
        [title]="tooltip()"
        (click)="$event.stopPropagation()"
        ><ng-container [ngTemplateOutlet]="label"
      /></a>
    } @else {
      <span #text class="app-entity-link__fallback" [title]="tooltip()"
        ><ng-container [ngTemplateOutlet]="label"
      /></span>
    }
  `,
  styles: `
    :host {
      display: inline-block;
      min-inline-size: 0;
      max-inline-size: 100%;
      vertical-align: bottom;
      font-family: var(--fontFamily);
      font-size: max(1em, var(--appTextMeta));
      font-variant-numeric: tabular-nums;
      --reference-color: var(--appHeadingColor);
    }
    :host(.app-entity-link--unnamed) {
      font-family: var(--appFontMono);
      --reference-color: var(--appMutedTextColor);
    }
    .app-entity-link,
    .app-entity-link__fallback {
      display: block;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      unicode-bidi: isolate;
      color: var(--reference-color);
    }
    .app-entity-link {
      text-decoration: none;
      transition: color var(--app-motion-duration) var(--app-motion-ease);
    }
    .app-entity-link:hover,
    .app-entity-link:focus-visible {
      color: var(--appHeadingColor);
      text-decoration: underline;
      text-underline-offset: var(--appSpace1);
    }
    @media (prefers-reduced-motion: reduce) {
      .app-entity-link {
        transition: none;
      }
    }
  `,
})
export class EntityLinkComponent {
  private readonly text = viewChild<ElementRef<HTMLElement>>('text');
  private readonly projectedText = signal('');
  readonly name = input<string | null | undefined>(undefined);
  readonly tooltip = computed(() =>
    this.name() === undefined
      ? this.projectedText()
      : this.name()?.trim() || (this.id() != null ? `#${this.id()}` : '—'),
  );
  readonly isUnnamedReference = computed(() => /^#\S+$/.test(this.tooltip()));

  constructor() {
    afterEveryRender(() =>
      this.projectedText.set(this.text()?.nativeElement.textContent?.trim() ?? ''),
    );
  }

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
