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

interface Crumb {
  readonly label: string;
  readonly path: string;
  readonly active: boolean;
}

/**
 * Ported from Tagus's `.breadcrumb-card` header block that opens every page
 * (`<h5>` + `ol.breadcrumb` — here an `<h1>` on the h5 scale, so every page has
 * exactly one h1), rendered from the activated route chain instead
 * of being hand-written per screen. The deepest crumb is the active one, and
 * its label is also the page heading.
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
 * Consecutive crumbs that resolve to the **same key** are collapsed. A feature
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
    <div class="breadcrumb-card mb-25 d-md-flex align-items-center justify-content-space-between">
      <!-- The page's one h1, kept at Tagus's h5 size through the .h5 scale class. -->
      <h1 class="h5 mb-0 page-header__title">{{ title() | translate }}</h1>
      <nav [attr.aria-label]="'nav.breadcrumb' | translate">
        <ol class="breadcrumb mb-0 ps-0">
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
    </div>
  `,
})
export class PageHeaderComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  private readonly crumbsSignal = signal<readonly Crumb[]>([]);
  private readonly titleSignal = signal<string>('page.dashboard.title');

  readonly crumbs = this.crumbsSignal.asReadonly();
  readonly title = this.titleSignal.asReadonly();

  readonly hasCrumbs = computed(() => this.crumbsSignal().length > 0);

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
