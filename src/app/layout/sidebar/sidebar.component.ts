import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatExpansionModule } from '@angular/material/expansion';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { NavItem } from '@core/models/nav-item.model';
import { ThemeService } from '@core/preferences/theme.service';
import { NAV_ITEMS } from '@layout/navigation/nav.config';
import { SidebarCollapseService } from '@layout/sidebar/sidebar-collapse.service';

interface NavSection {
  readonly section: string;
  readonly items: readonly NavItem[];
}

/**
 * Tagus's sidebar (`common/sidebar/sidebar.component.html`) re-implemented
 * data-driven over `NavItem[]` with permission filtering (plan §8.3), instead
 * of the template's ~900 lines of hand-written nav markup. The DOM keeps
 * Tagus's structure — `.sidebar-area`, `.logo`, `.burger-menu`,
 * `.sidebar-menu` > `mat-accordion` with `.sub-title` section headings,
 * expansion panels for parents, `sidebar-menu-link` for leaf routes — so the
 * ported `_sidebar.scss` styles it as-is. Icons are Remix Icon classes; Tagus
 * mixes `flaticon-*` and `ri-*`, and the plan ships Remix Icon only.
 */
@Component({
  selector: 'app-sidebar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [RouterLink, RouterLinkActive, TranslatePipe, MatExpansionModule],
  template: `
    <aside
      class="sidebar-area bg-white box-shadow"
      [class.active]="collapse.collapsed()"
      [class.dark-sidebar]="theme.state().sidebarDark"
      [class.right-sidebar]="theme.state().sidebarRight"
      [class.hide-sidebar]="theme.state().sidebarHidden"
      [attr.aria-label]="'nav.primary' | translate"
    >
      <div class="logo bg-white">
        <a routerLink="/dashboard" class="logo-link d-flex align-items-center">
          <span class="logo-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" focusable="false">
              <path d="M12 2 2 7l10 5 10-5-10-5Z" />
              <path d="M2 12l10 5 10-5" opacity="0.7" />
              <path d="M2 17l10 5 10-5" opacity="0.4" />
            </svg>
          </span>
          <span class="logo-text">{{ 'nav.brand' | translate }}</span>
        </a>
      </div>
      <button
        type="button"
        class="burger-menu"
        [class.active]="collapse.collapsed()"
        [attr.aria-pressed]="collapse.collapsed()"
        [attr.aria-label]="'nav.toggleSidebar' | translate"
        (click)="collapse.toggle()"
      >
        <span class="top-bar"></span>
        <span class="middle-bar"></span>
        <span class="bottom-bar"></span>
      </button>
      <div class="sidebar-scroll-area">
        <div class="sidebar-inner">
          <div class="sidebar-menu">
            <mat-accordion [displayMode]="'flat'">
              @for (group of navSections(); track group.section) {
                <span class="sub-title gray-color">{{ group.section | translate }}</span>
                @for (item of group.items; track item.label) {
                  @if (item.route) {
                    <a
                      class="sidebar-menu-link"
                      [routerLink]="item.route"
                      routerLinkActive="active"
                      [routerLinkActiveOptions]="{ exact: true }"
                      #leafActive="routerLinkActive"
                      [attr.aria-current]="leafActive.isActive ? 'page' : null"
                    >
                      <i [class]="item.icon" aria-hidden="true"></i>
                      <span class="title">{{ item.label | translate }}</span>
                    </a>
                  } @else {
                    <mat-expansion-panel
                      [expanded]="isOpen(item)"
                      (opened)="setOpen(item, true)"
                      (closed)="setOpen(item, false)"
                    >
                      <mat-expansion-panel-header>
                        <mat-panel-title>
                          <i [class]="item.icon" aria-hidden="true"></i>
                          <span class="title">{{ item.label | translate }}</span>
                        </mat-panel-title>
                      </mat-expansion-panel-header>
                      <ul class="sidebar-sub-menu">
                        @for (child of item.children; track child.label) {
                          <li class="sidemenu-item">
                            <a
                              class="sidemenu-link"
                              [routerLink]="child.route"
                              routerLinkActive="active"
                              [routerLinkActiveOptions]="{ exact: true }"
                              #childActive="routerLinkActive"
                              [attr.aria-current]="childActive.isActive ? 'page' : null"
                            >
                              {{ child.label | translate }}
                            </a>
                          </li>
                        }
                      </ul>
                    </mat-expansion-panel>
                  }
                }
              }
            </mat-accordion>
          </div>
        </div>
      </div>
    </aside>
  `,
  styles: `
    /* ngx-scrollbar replacement: plain scrolling area over the fixed logo. */
    .sidebar-scroll-area {
      height: 100vh;
      overflow-y: auto;
      overscroll-behavior: contain;
    }

    /*
     * Tagus's logo is an <img>; our brand is an inline SVG mark, sized to the
     * same 30px slot with Tagus's primary color. Gap replaces physical
     * margin-left/right so LTR and RTL keep the same icon↔wordmark spacing.
     */
    .logo-link {
      gap: 10px;
      min-width: 0;
    }

    .logo-mark {
      display: inline-grid;
      width: 30px;
      height: 30px;
      flex: 0 0 auto;
      place-items: center;
      color: var(--heraBlueColor);
      margin: 0 !important;
    }

    .logo-mark svg {
      width: 26px;
      height: 26px;
      fill: none;
      stroke: currentcolor;
      stroke-width: 1.75;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    /*
     * Keep the wordmark on one line like English "CartJoin Admin". Arabic
     * glyphs are wider at 24px, so slightly tighten size/leading in RTL and
     * align to the writing-mode start edge (right in Arabic).
     */
    .logo-text {
      flex: 1 1 auto;
      min-width: 0;
      margin: 0 !important;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      text-align: start;
      line-height: 1.25;
    }

    :host-context([dir='rtl']) .logo-text,
    :host-context(.rtl-enabled) .logo-text {
      font-size: 20px;
      letter-spacing: 0;
    }

    .burger-menu {
      padding: 0;
      background: none;
      border: none;
      cursor: pointer;
    }
  `,
})
export class SidebarComponent {
  readonly items = input<readonly NavItem[]>(NAV_ITEMS);
  readonly theme = inject(ThemeService);
  readonly collapse = inject(SidebarCollapseService);

  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  private readonly expandedSignal = signal<ReadonlySet<string>>(new Set());

  readonly visibleItems = computed(() => this.items().flatMap((item) => this.filterItem(item)));

  /** Consecutive permission-filtered items grouped under their Tagus `.sub-title`. */
  readonly navSections = computed<readonly NavSection[]>(() => {
    const sections: NavSection[] = [];

    for (const item of this.visibleItems()) {
      const label = item.section ?? '';
      const current = sections[sections.length - 1];

      if (current && current.section === label) {
        sections[sections.length - 1] = { section: label, items: [...current.items, item] };
      } else {
        sections.push({ section: label, items: [item] });
      }
    }

    return sections.filter((section) => section.section !== '' || sections.length === 1);
  });

  constructor() {
    this.expandActiveGroup();

    this.router.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((event) => {
      if (event instanceof NavigationEnd) {
        this.expandActiveGroup();
      }
    });
  }

  isOpen(item: NavItem): boolean {
    return this.expandedSignal().has(item.label);
  }

  setOpen(item: NavItem, open: boolean): void {
    this.expandedSignal.update((current) => {
      const next = new Set(current);
      if (open) {
        next.add(item.label);
      } else {
        next.delete(item.label);
      }
      return next;
    });
  }

  /** The group containing the active route starts expanded (Tagus marks it `.active`). */
  private expandActiveGroup(): void {
    const url = this.router.url;
    const expanded = new Set<string>();

    for (const item of this.visibleItems()) {
      const hasActiveChild = item.children?.some(
        (child) => child.route !== undefined && url.startsWith(child.route),
      );
      if (hasActiveChild) {
        expanded.add(item.label);
      }
    }

    this.expandedSignal.set(expanded);
  }

  private filterItem(item: NavItem): readonly NavItem[] {
    const role = this.session.tenantAdmin()?.role ?? null;

    if (item.children?.length) {
      const children = item.children.flatMap((child) => this.filterItem(child));
      return children.length ? [{ ...item, children }] : [];
    }

    return this.permissions.hasAny(role, item.permission) ? [item] : [];
  }
}
