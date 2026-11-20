import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import {
  ActivatedRoute,
  ActivatedRouteSnapshot,
  NavigationEnd,
  Router,
  RouterLink,
} from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';

interface Crumb {
  readonly label: string;
  readonly path: string;
  readonly active: boolean;
}

/**
 * The shared heading and breadcrumb trail come from the active route.
 * The deepest crumb is active and supplies the heading.
 *
 * A route contributes **`data.breadcrumb`**, which every route inside this
 * shell declares (the convention is in CLAUDE.md's definition of done). Until
 * Phase 10 the renderer read `data.title` instead, so `breadcrumb` was dead
 * configuration on some 200 routes and the trail carried document titles.
 *
 * There is deliberately **no fallback to `title`**: Angular merges a parent's
 * `data` into a child's, so a child declaring only `title` would silently
 * inherit its parent's `breadcrumb` anyway, and a fallback would make which of
 * the two won depend on that inheritance. The eight routes with a title and no
 * breadcrumb — auth, the style guide, forbidden, not-found — render no trail.
 *
 * Consecutive crumbs that resolve to the same translated label are collapsed. A feature
 * is a parent route naming the feature (`orders.title`) wrapping a child list
 * route naming its screen (`orders.list.title`), and both read "Orders" — so
 * every list screen in the application showed "Dashboard / Orders / Orders"
 * until that collapse was added. Deeper screens are unaffected: "New order"
 * and "Order" differ from their parent and both still appear.
 */
@Component({
  selector: 'app-page-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [RouterLink, TranslatePipe],
  template: `
    @if (title() !== 'page.dashboard.title') {
      <header class="page-header">
        <h1 class="page-header__title">{{ title() | translate }}</h1>
        @if (hasCrumbs()) {
          <nav [attr.aria-label]="'nav.breadcrumb' | translate">
            <ol class="breadcrumb">
              <li class="breadcrumb-item">
                <a routerLink="/dashboard">{{ 'nav.dashboard' | translate }}</a>
              </li>
              @for (crumb of crumbs(); track crumb.path) {
                <li
                  class="breadcrumb-item"
                  [class.active]="crumb.active"
                  [attr.aria-current]="crumb.active ? 'page' : null"
                >
                  @if (crumb.active) {
                    {{ crumb.label | translate }}
                  } @else {
                    <a [routerLink]="crumb.path">{{ crumb.label | translate }}</a>
                  }
                </li>
              }
            </ol>
          </nav>
        }
      </header>
    }
  `,
  styles: `
    .page-header {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: var(--appContentGap);
      padding-block-end: var(--appContentGap);
      margin-block-end: var(--appContentGap);
      border-block-end: 1px solid var(--appActionBarBorderColor);
    }

    .page-header__title {
      min-inline-size: 0;
      margin: 0;
      color: var(--cj-ink);
      font-size: var(--cj-text-2xl);
      font-family: var(--appFontSans);
      font-weight: var(--cj-weight-semibold);
      line-height: var(--cj-leading-snug);
      letter-spacing: -0.01em;
      overflow-wrap: anywhere;
    }

    nav {
      min-inline-size: 0;
      margin-inline: 0;
      padding-inline: 0;
    }

    .breadcrumb {
      display: flex;
      flex-wrap: wrap;
      gap: 0.25em 0.65em;
      margin: 0;
      padding: 0;
      list-style: none;
      color: var(--appTextColor);
      font-size: var(--cj-text-sm);
      overflow-wrap: anywhere;
    }

    .page-header .breadcrumb-item {
      margin: 0;
      padding: 0;
    }

    .breadcrumb-item + .breadcrumb-item::before {
      display: inline-block;
      inline-size: 0.3em;
      block-size: 0.3em;
      margin-inline-end: 0.65em;
      border-radius: var(--appRadiusPill);
      background: currentColor;
      vertical-align: middle;
      content: '';
    }

    .breadcrumb a {
      padding-inline: 0;
      color: var(--heraBlueColor);
    }

    .breadcrumb [aria-current='page'] {
      color: var(--appHeadingColor);
    }
  `,
})
export class PageHeaderComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);

  private readonly crumbsSignal = signal<readonly Crumb[]>([]);
  private readonly titleSignal = signal<string>('page.dashboard.title');

  readonly crumbs = translatedComputed(() => {
    const result: Crumb[] = [];
    for (const crumb of this.crumbsSignal()) {
      const previous = result.at(-1);
      if (
        previous &&
        this.i18n.instant(previous.label).trim() === this.i18n.instant(crumb.label).trim()
      ) {
        result[result.length - 1] = crumb;
      } else {
        result.push(crumb);
      }
    }
    return result;
  });
  readonly title = this.titleSignal.asReadonly();

  readonly hasCrumbs = computed(() => this.crumbs().length > 0);

  constructor() {
    this.collect();

    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof NavigationEnd) {
        this.collect();
      }
    });
  }

  private collect(): void {
    const crumbs: Crumb[] = [];
    let path = '';
    let node: ActivatedRouteSnapshot | null = this.route.root.snapshot;

    while (node) {
      path += node.url.map((segment) => `/${segment.path}`).join('');
      const label = crumbLabel(node);

      if (label !== null && path !== '' && path !== '/dashboard') {
        // A parent naming the feature and a child naming its list screen
        // resolve to the same word; showing it twice is noise, and the deeper
        // path is the one worth linking to.
        if (crumbs[crumbs.length - 1]?.label === label) {
          crumbs[crumbs.length - 1] = { label, path, active: false };
        } else {
          crumbs.push({ label, path, active: false });
        }
      }

      node = node.firstChild;
    }

    const last = crumbs.length ? crumbs[crumbs.length - 1] : null;
    this.titleSignal.set('page.dashboard.title');
    if (last) {
      crumbs[crumbs.length - 1] = { ...last, active: true };
      this.titleSignal.set(last.label);
    }

    this.crumbsSignal.set(crumbs);
  }
}

/** The route's own breadcrumb key, or its parent's, which Angular inherits. */
function crumbLabel(node: ActivatedRouteSnapshot): string | null {
  const breadcrumb = node.data['breadcrumb'];
  return typeof breadcrumb === 'string' && breadcrumb !== '' ? breadcrumb : null;
}
