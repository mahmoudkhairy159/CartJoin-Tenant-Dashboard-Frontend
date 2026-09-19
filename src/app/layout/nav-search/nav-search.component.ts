import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  MatAutocompleteModule,
  MatAutocompleteSelectedEvent,
  MatAutocompleteTrigger,
} from '@angular/material/autocomplete';
import { Router } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { NAV_ITEMS } from '@layout/navigation/nav.config';
import { FlatNavLink, flattenNavLinks } from '@layout/navigation/nav-tree.utils';

interface NavSearchHit extends FlatNavLink {
  readonly text: string;
  readonly sectionText: string;
}

const MAX_HITS = 8;

/**
 * The header search box, wired. Tagus ships the `.search-box` chrome with no
 * behaviour and the backend exposes no global search endpoint, so the honest
 * thing the control can do is what an operator on a 60-feature dashboard needs
 * most: jump to a page by name. Matches the permission-filtered `NavItem[]`
 * (the same source as the sidebar and the apps launcher) in the active locale,
 * and navigates on selection. `/` focuses it from anywhere outside a field.
 */
@Component({
  selector: 'app-nav-search',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, MatAutocompleteModule, TranslatePipe],
  host: {
    '(document:keydown./)': 'onSlash($event)',
  },
  template: `
    <form class="search-box position-relative" role="search" (submit)="onSubmit($event)">
      <input
        #searchInput
        type="search"
        class="input-search d-block"
        autocomplete="off"
        [attr.aria-label]="'nav.jumpTo' | translate"
        [placeholder]="'nav.jumpTo' | translate"
        [ngModel]="query()"
        [ngModelOptions]="{ standalone: true }"
        [matAutocomplete]="pages"
        (ngModelChange)="query.set($event)"
        (keydown.escape)="onEscape()"
      />
      <button type="submit" [attr.aria-label]="'nav.search' | translate">
        <i class="ri-search-line" aria-hidden="true"></i>
      </button>
    </form>

    <mat-autocomplete
      #pages="matAutocomplete"
      class="nav-search-panel"
      [displayWith]="displayNothing"
      (optionSelected)="onSelected($event)"
    >
      @for (hit of hits(); track hit.route) {
        <mat-option [value]="hit.route">
          <span class="nav-search__hit">
            <i [class]="hit.icon" aria-hidden="true"></i>
            <span class="nav-search__hit-label">{{ hit.text }}</span>
            <small class="nav-search__hit-section">{{ hit.sectionText }}</small>
          </span>
        </mat-option>
      } @empty {
        @if (query().trim().length > 0) {
          <mat-option disabled class="nav-search__empty">
            {{ 'nav.noJumpResults' | translate }}
          </mat-option>
        }
      }
    </mat-autocomplete>
  `,
  styles: `
    :host {
      display: block;
    }
  `,
})
export class NavSearchComponent {
  private readonly router = inject(Router);
  private readonly translate = inject(TranslateService);
  private readonly i18n = inject(I18nService);
  private readonly session = inject(SessionStore);
  private readonly permissions = inject(PermissionService);
  private readonly searchInput = viewChild.required<ElementRef<HTMLInputElement>>('searchInput');
  private readonly autocompleteTrigger = viewChild.required(MatAutocompleteTrigger);

  readonly query = signal('');

  /** Permission-filtered links with their labels resolved in the active locale. */
  private readonly links = computed<readonly NavSearchHit[]>(() => {
    // Read the language so labels re-resolve after a locale switch.
    this.i18n.language();
    const role = this.session.tenantAdmin()?.role ?? null;
    return flattenNavLinks(NAV_ITEMS)
      .filter((link) => this.permissions.hasAny(role, link.permission))
      .map((link) => ({
        ...link,
        text: this.translate.instant(link.label) as string,
        // The ancestor trail locates a page far better than the section does
        // now that the tree is three levels deep — "Sales › Payments" rather
        // than "Main". Falls back to the section for a top-level link.
        sectionText: link.trail.length
          ? link.trail.map((label) => this.translate.instant(label) as string).join(' › ')
          : (this.translate.instant(link.section) as string),
      }));
  });

  readonly hits = computed<readonly NavSearchHit[]>(() => {
    const needle = this.query().trim().toLocaleLowerCase();
    if (needle.length === 0) {
      return [];
    }
    const links = this.links();
    const startsWith = links.filter((link) => link.text.toLocaleLowerCase().startsWith(needle));
    const contains = links.filter(
      (link) =>
        !startsWith.includes(link) &&
        (link.text.toLocaleLowerCase().includes(needle) ||
          link.sectionText.toLocaleLowerCase().includes(needle)),
    );
    return [...startsWith, ...contains].slice(0, MAX_HITS);
  });

  /** The input keeps showing the typed query, never the selected route. */
  readonly displayNothing = (): string => '';

  onSelected(event: MatAutocompleteSelectedEvent): void {
    const route = event.option.value as string;
    this.query.set('');
    void this.router.navigateByUrl(route);
  }

  /**
   * Enter belongs to the autocomplete while its panel is open with a
   * highlighted option: the trigger selects that option itself, and jumping to
   * the first hit here would race it (and could land on a different page from
   * the one the operator arrowed down to).
   */
  onSubmit(event: Event): void {
    event.preventDefault();
    const trigger = this.autocompleteTrigger();
    if (trigger.panelOpen && trigger.activeOption) {
      return;
    }
    const first = this.hits()[0];
    if (first) {
      this.query.set('');
      void this.router.navigateByUrl(first.route);
    }
  }

  /** Escape abandons the search: the query is dropped and focus leaves the field. */
  onEscape(): void {
    this.query.set('');
    this.searchInput().nativeElement.blur();
  }

  /** Lets the header hand focus here, e.g. from the apps launcher's footer. */
  focus(): void {
    this.searchInput().nativeElement.focus();
  }

  onSlash(event: Event): void {
    const target = event.target as HTMLElement | null;
    if (target && (target.isContentEditable || /^(input|textarea|select)$/i.test(target.tagName))) {
      return;
    }
    event.preventDefault();
    this.focus();
  }
}
