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
 * (`<h5>` + `ol.breadcrumb`), rendered from the activated route chain instead
 * of being hand-written per screen. Each route contributes its `data.title`
 * translation key; the deepest one is the active crumb.
 */
@Component({
  selector: 'app-page-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [RouterLink, TranslatePipe],
  template: `
    <div class="breadcrumb-card mb-25 d-md-flex align-items-center justify-content-space-between">
      <h5 class="mb-0">{{ title() | translate }}</h5>
      <ol class="breadcrumb mb-0 ps-0">
        <li class="breadcrumb-item">
          <a routerLink="/dashboard">{{ 'nav.dashboard' | translate }}</a>
        </li>
        @for (crumb of crumbs(); track crumb.path) {
          <li class="breadcrumb-item" [class.active]="crumb.active">
            @if (crumb.active) {
              {{ crumb.label | translate }}
            } @else {
              <a [routerLink]="crumb.path">{{ crumb.label | translate }}</a>
            }
          </li>
        }
      </ol>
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
      const label = node.data['title'];

      if (typeof label === 'string' && path !== '' && path !== '/dashboard') {
        crumbs.push({ label, path, active: false });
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
