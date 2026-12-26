import { AppImageComponent } from '@cartjoin/dashboard-core/image';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule, MatMenuTrigger } from '@angular/material/menu';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, of } from 'rxjs';

import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { NavItem } from '@core/models/nav-item.model';
import { ThemeService } from '@core/preferences/theme.service';
import { MY_STORE_PERMISSIONS } from '@features/my-store/my-store.permissions';
import { MyStoreApiService } from '@features/my-store/services/my-store-api.service';
import { MyStoreStore } from '@features/my-store/services/my-store.store';
import { NavSearchComponent } from '@layout/nav-search/nav-search.component';
import { NAV_ITEMS } from '@layout/navigation/nav.config';
import { NotificationBellComponent } from '@layout/notification-bell/notification-bell.component';
import { SidebarCollapseService } from '@layout/sidebar/sidebar-collapse.service';
import { LanguageSwitcherComponent } from '@shared/components/language-switcher/language-switcher.component';
import { personInitials } from '@shared/utils/person-initials';

/**
 * Tagus `common/header/header.component.html` — burger, apps launcher, search
 * field, launcher, store label and profile trigger. Demo
 * photography, flag assets and fake email/notification rows are not ported;
 * the dropdown chrome is Tagus's `.menu-dropdown`, filled with real routes or
 * an empty state. Dark mode uses Tagus's `component-dark-theme` class on the
 * header itself (`body.dark-theme` still drives the rest of the app).
 */
@Component({
  selector: 'app-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [
    AppImageComponent,
    MatMenuModule,
    MatButtonModule,
    RouterLink,
    TranslatePipe,
    LanguageSwitcherComponent,
    NavSearchComponent,
    NotificationBellComponent,
  ],
  template: `
    <header
      class="header-area bg-white border-bottom-radius box-shadow"
      [class.active]="collapse.collapsed()"
      [class.component-dark-theme]="theme.state().appearance === 'dark'"
      [class.rtl-enabled]="i18n.direction() === 'rtl'"
    >
      <div class="header-toolbar">
        <div class="header-left-side d-flex align-items-center">
          <button
            type="button"
            id="header-sidebar-toggle"
            class="burger-menu"
            [class.active]="collapse.collapsed()"
            aria-controls="app-sidebar-panel"
            [attr.aria-haspopup]="collapse.drawerViewport() ? 'dialog' : null"
            [attr.aria-expanded]="
              collapse.drawerViewport() ? collapse.collapsed() : !collapse.collapsed()
            "
            [attr.aria-label]="'nav.toggleSidebar' | translate"
            (click)="collapse.toggle()"
          >
            <span class="top-bar"></span>
            <span class="middle-bar"></span>
            <span class="bottom-bar"></span>
          </button>

          <!-- Tagus's search box, wired as a jump-to-page control (no global
               search endpoint exists on the admin guard). -->
          <app-nav-search />
        </div>

        <ul class="header-right-side">
          <li class="header-apps-item">
            <button
              type="button"
              mat-icon-button
              class="menu-btn rounded-circle p-0 border-none position-relative"
              #appsTrigger="matMenuTrigger"
              [matMenuTriggerFor]="appsMenu"
              [attr.aria-label]="'nav.apps' | translate"
            >
              <i class="ri-apps-2-line" aria-hidden="true"></i>
            </button>
            <mat-menu class="apps-launcher" #appsMenu="matMenu" xPosition="after">
              <div class="apps-launcher__header">
                <h5 class="m-0">{{ 'nav.apps' | translate }}</h5>
              </div>
              @if (appShortcuts().length > 20) {
                <div
                  class="apps-launcher__search"
                  role="group"
                  [attr.aria-label]="'nav.searchAllPages' | translate"
                  tabindex="-1"
                  (click)="$event.stopPropagation()"
                  (keydown.enter)="$event.stopPropagation()"
                >
                  <input
                    type="search"
                    [value]="appQuery()"
                    [attr.aria-label]="'nav.searchAllPages' | translate"
                    [placeholder]="'nav.searchAllPages' | translate"
                    (input)="appQuery.set($any($event.target).value)"
                    (keydown)="onAppSearchKeydown($event)"
                  />
                </div>
              }
              <div class="apps-launcher__body">
                <div class="apps-launcher__grid">
                  @for (item of filteredApps(); track item.route) {
                    <a
                      mat-menu-item
                      class="apps-launcher__tile"
                      [title]="item.label | translate"
                      [routerLink]="item.route"
                    >
                      <i [class]="item.icon" aria-hidden="true"></i>
                      <span class="d-block mb-0 fw-medium">{{ item.label | translate }}</span>
                    </a>
                  }
                </div>
              </div>
              <div class="apps-launcher__footer">
                <!-- The launcher shows only the first few pages; the rest are one
                   search away, so the footer hands focus to the search box. -->
                <button
                  type="button"
                  class="apps-launcher__find"
                  data-testid="apps-menu-search"
                  (click)="focusSearch()"
                >
                  {{ 'nav.searchAllPages' | translate }}
                  <i class="ri-arrow-right-s-line" aria-hidden="true"></i>
                </button>
              </div>
            </mat-menu>
          </li>
          <li>
            <app-language-switcher variant="toggle" />
          </li>

          <li>
            <button
              type="button"
              mat-icon-button
              class="btn p-0 border-none rounded-circle position-relative"
              (click)="theme.toggleAppearance()"
              [attr.aria-label]="
                (theme.state().appearance === 'dark' ? 'appearance.useLight' : 'appearance.useDark')
                  | translate
              "
            >
              <i
                [class]="theme.state().appearance === 'dark' ? 'ri-sun-line' : 'ri-moon-line'"
                aria-hidden="true"
              ></i>
            </button>
          </li>

          @if (myStore.name(); as storeName) {
            <li class="header-store-item">
              <!--
                The acting store, so the operator can tell which tenant they're
                in at a glance — the session payload carries only the admin's
                own identity, never the store's.
              -->
              <span
                class="store-chip fw-medium"
                [title]="storeName"
                data-testid="header-store-name"
              >
                <i class="ri-store-2-line" aria-hidden="true"></i>
                <bdi class="store-chip__label">{{ storeName }}</bdi>
              </span>
            </li>
          }

          <li>
            <!--
              Was a hardcoded empty Tagus demo dropdown; now the real
              /me/notifications bell, fed by the polling NotificationTransport.
            -->
            <app-notification-bell />
          </li>
          <li>
            <!-- Keep the identity accessible when the phone layout shows only its avatar. -->
            <button
              type="button"
              mat-button
              class="profile-btn header-profile-trigger main-color border-none bg-transparent position-relative"
              data-testid="profile-trigger"
              [attr.aria-label]="displayName()"
              [matMenuTriggerFor]="profileMenu"
            >
              <span class="profile-avatar rounded-circle" aria-hidden="true">
                @if (imageUrl(); as url) {
                  <img appImage appImagePlaceholder [src]="url" alt="" />
                } @else {
                  {{ initials() }}
                }
              </span>
              <span class="profile-copy">
                <bdi class="profile-name" [title]="displayName()">{{ displayName() }}</bdi>
                <bdi class="profile-role" [title]="roleName()">{{ roleName() }}</bdi>
              </span>
              <i class="ri-arrow-down-s-line profile-chevron" aria-hidden="true"></i>
            </button>

            <mat-menu #profileMenu="matMenu" class="profile-menu-dropdown" xPosition="before">
              <a mat-menu-item routerLink="/profile">
                <i class="ri-user-3-line" aria-hidden="true"></i>
                <span>{{ 'profile.title' | translate }}</span>
              </a>
              <a mat-menu-item routerLink="/profile/change-password">
                <i class="ri-lock-line" aria-hidden="true"></i>
                <span>{{ 'profile.changePassword.title' | translate }}</span>
              </a>
              <a mat-menu-item routerLink="/auth/logout">
                <i class="ri-shut-down-line" aria-hidden="true"></i>
                <span>{{ 'auth.logout' | translate }}</span>
              </a>
            </mat-menu>
          </li>
        </ul>
      </div>
    </header>
  `,
  styles: `
    .store-chip {
      display: inline-flex;
      align-items: center;
      gap: var(--appSpace2);
      padding-inline: var(--appSpace2);
      block-size: var(--appTouchTarget);
      max-inline-size: var(--appHeaderStoreWidth);
      overflow: hidden;
      border: var(--appHairlineWidth) solid var(--appBorderColor);
      border-radius: var(--appRadiusControl);
      color: var(--appHeadingColor);
      font-size: var(--appTextSmall);
      white-space: nowrap;
    }

    .store-chip bdi {
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .store-chip i {
      color: var(--appMutedTextColor);
      font-size: var(--appIconSize);
    }
  `,
})
export class HeaderComponent {
  readonly theme = inject(ThemeService);
  readonly collapse = inject(SidebarCollapseService);
  readonly i18n = inject(I18nService);
  readonly session = inject(SessionStore);
  readonly myStore = inject(MyStoreStore);

  private readonly permissions = inject(PermissionService);
  private readonly myStoreApi = inject(MyStoreApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly appsTrigger = viewChild.required<MatMenuTrigger>('appsTrigger');
  private readonly navSearch = viewChild.required(NavSearchComponent);

  constructor() {
    // Gated on `my-tenant-management.show`, same as the suspension banner:
    // asking without it would spend a request to earn a 403 on every load.
    if (this.permissions.has(this.session.tenantAdmin()?.role, MY_STORE_PERMISSIONS.show)) {
      this.myStoreApi
        .show()
        .pipe(
          catchError(() => of(undefined)),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe();
    }
  }

  readonly displayName = computed(() => this.session.tenantAdmin()?.name ?? '');
  readonly imageUrl = computed(() => this.session.tenantAdmin()?.image_url ?? null);
  readonly roleName = computed(() => this.session.tenantAdmin()?.role?.name ?? '');

  /**
   * All permitted pages, in navigation order. Every permitted leaf
   * (some eighty) used to land here, which made the launcher a second, longer
   * sidebar; the rest are reachable through the search the footer focuses.
   */
  readonly appShortcuts = computed(() => {
    const role = this.session.tenantAdmin()?.role ?? null;
    return flattenNav(NAV_ITEMS).filter(
      (item) => item.route !== undefined && this.permissions.hasAny(role, item.permission),
    );
  });

  readonly appQuery = signal('');
  readonly filteredApps = computed(() => {
    this.i18n.catalogueVersion();
    const query = this.appQuery().trim().toLocaleLowerCase();
    return this.appShortcuts().filter(
      (item) => !query || this.i18n.instant(item.label).toLocaleLowerCase().includes(query),
    );
  });
  onAppSearchKeydown(event: KeyboardEvent): void {
    if (!['ArrowDown', 'ArrowUp', 'Escape', 'Tab'].includes(event.key)) event.stopPropagation();
  }
  readonly initials = computed(() => personInitials(this.displayName()));

  focusSearch(): void {
    this.appsTrigger().closeMenu();
    this.navSearch().focus();
  }
}

function flattenNav(items: readonly NavItem[]): readonly NavItem[] {
  return items.flatMap((item) => (item.children?.length ? flattenNav(item.children) : [item]));
}
