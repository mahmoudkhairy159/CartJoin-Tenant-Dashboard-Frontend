import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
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
import { CustomizerTriggerComponent } from '@layout/customizer/customizer-trigger.component';
import { NotificationBellComponent } from '@layout/notification-bell/notification-bell.component';
import { SidebarCollapseService } from '@layout/sidebar/sidebar-collapse.service';
import { LanguageSwitcherComponent } from '@shared/components/language-switcher/language-switcher.component';
import { personInitials } from '@shared/utils/person-initials';

/**
 * Tagus `common/header/header.component.html` — burger, apps launcher, search
 * pill, circular icon buttons, date chip and stacked profile trigger. Demo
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
    MatMenuModule,
    MatButtonModule,
    RouterLink,
    TranslatePipe,
    LanguageSwitcherComponent,
    NavSearchComponent,
    NotificationBellComponent,
    CustomizerTriggerComponent,
  ],
  template: `
    <header
      class="header-area bg-white border-bottom-radius box-shadow"
      [class.active]="collapse.collapsed()"
      [class.right-sidebar]="theme.state().sidebarRight"
      [class.hide-sidebar]="theme.state().sidebarHidden"
      [class.dark-header]="theme.state().headerDark"
      [class.component-dark-theme]="theme.state().appearance === 'dark'"
      [class.card-borderd-theme]="theme.state().cardBorder"
      [class.card-border-radius]="!theme.state().cardRounded"
      [class.rtl-enabled]="i18n.direction() === 'rtl'"
    >
      <div class="header-toolbar">
        <div class="header-left-side d-flex align-items-center">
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

          <!-- Tagus's search box, wired as a jump-to-page control (no global
               search endpoint exists on the admin guard). -->
          <app-nav-search />
        </div>

        <div class="header-secondary-area">
          <ul class="header-secondary-actions">
            <li>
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
              <mat-menu class="menu-dropdown" #appsMenu="matMenu" xPosition="after">
                <div class="menu-header d-flex align-items-center justify-content-space-between">
                  <h5 class="m-0">{{ 'nav.apps' | translate }}</h5>
                </div>
                <div class="menu-body">
                  <div class="d-flex flex-wrap align-items-center">
                    @for (item of appShortcuts(); track item.route) {
                      <a class="dropdown-item" [routerLink]="item.route">
                        <i [class]="item.icon" aria-hidden="true"></i>
                        <span class="d-block mb-0 fw-medium">{{ item.label | translate }}</span>
                      </a>
                    }
                  </div>
                </div>
                <div class="menu-footer">
                  <!-- The launcher shows only the first few pages; the rest are one
                   search away, so the footer hands focus to the search box. -->
                  <button
                    type="button"
                    class="menu-footer__search fw-medium position-relative"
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
              <app-language-switcher variant="menu" />
            </li>

            <li>
              <button
                type="button"
                mat-icon-button
                class="btn p-0 border-none rounded-circle position-relative"
                (click)="theme.toggleAppearance()"
                [attr.aria-label]="
                  (theme.state().appearance === 'dark'
                    ? 'appearance.useLight'
                    : 'appearance.useDark'
                  ) | translate
                "
              >
                <i
                  [class]="theme.state().appearance === 'dark' ? 'ri-sun-line' : 'ri-moon-line'"
                  aria-hidden="true"
                ></i>
              </button>
            </li>

            <li><app-customizer-trigger /></li>
          </ul>
          <div class="header-context">
            @if (myStore.name(); as storeName) {
              <div class="header-store-item">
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
                  <bdi>{{ storeName }}</bdi>
                </span>
              </div>
            }

            <div class="header-date-item">
              <!-- Tagus draws this as a button; it is a label. -->
              <time
                class="header-date"
                [attr.datetime]="isoDate"
                [attr.aria-label]="fullDate()"
                data-testid="header-date"
              >
                <i class="ri-calendar-line" aria-hidden="true"></i>
                {{ formattedDate() }}
              </time>
            </div>
          </div>
        </div>
        <ul class="header-right-side">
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
                  <img [src]="url" alt="" />
                } @else {
                  {{ initials() }}
                }
              </span>
              <span class="profile-copy">
                <span class="profile-role" [title]="roleName()">{{ roleName() }}</span>
                <span class="fw-medium profile-name" [title]="displayName()">{{
                  displayName()
                }}</span>
              </span>
            </button>

            <mat-menu #profileMenu="matMenu" class="profile-menu-dropdown" xPosition="before">
              <ul class="m-0">
                <li>
                  <a routerLink="/profile">
                    <i class="ri-user-3-line" aria-hidden="true"></i>
                    {{ 'profile.title' | translate }}
                  </a>
                </li>
                <li>
                  <a routerLink="/profile/change-password">
                    <i class="ri-lock-line" aria-hidden="true"></i>
                    {{ 'profile.changePassword.title' | translate }}
                  </a>
                </li>
                <li>
                  <a routerLink="/auth/logout">
                    <i class="ri-shut-down-line" aria-hidden="true"></i>
                    {{ 'auth.logout' | translate }}
                  </a>
                </li>
              </ul>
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
      padding: 0;
      max-inline-size: var(--appHeaderStoreWidth);
      overflow: hidden;
      border: 0;
      border-radius: var(--appRadiusPill);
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
  private readonly today = new Date();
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

  /** Machine-readable `datetime` for the header's date chip (`YYYY-MM-DD`). */
  readonly isoDate = toIsoDate(this.today);

  /**
   * `Intl` rather than `DatePipe`: Angular ships only `en` locale data, so the
   * pipe printed an English month under Arabic unless locale data is
   * registered per locale. The platform formatter needs no registration.
   */
  readonly formattedDate = computed(() =>
    new Intl.DateTimeFormat(this.i18n.language(), {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      numberingSystem: 'latn',
    }).format(this.today),
  );

  /** The weekday form, read out in full where the chip shows the short one. */
  readonly fullDate = computed(() =>
    new Intl.DateTimeFormat(this.i18n.language(), {
      dateStyle: 'full',
      numberingSystem: 'latn',
    }).format(this.today),
  );

  readonly displayName = computed(() => this.session.tenantAdmin()?.name ?? '');
  readonly imageUrl = computed(() => this.session.tenantAdmin()?.image_url ?? null);
  readonly roleName = computed(() => this.session.tenantAdmin()?.role?.name ?? '');

  /**
   * The first few permitted pages, in navigation order. Every permitted leaf
   * (some eighty) used to land here, which made the launcher a second, longer
   * sidebar; the rest are reachable through the search the footer focuses.
   */
  readonly appShortcuts = computed(() => {
    const role = this.session.tenantAdmin()?.role ?? null;
    return flattenNav(NAV_ITEMS)
      .filter((item) => item.route !== undefined && this.permissions.hasAny(role, item.permission))
      .slice(0, APP_SHORTCUT_LIMIT);
  });

  readonly initials = computed(() => personInitials(this.displayName()));

  focusSearch(): void {
    this.appsTrigger().closeMenu();
    this.navSearch().focus();
  }
}

export const APP_SHORTCUT_LIMIT = 8;

function toIsoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function flattenNav(items: readonly NavItem[]): readonly NavItem[] {
  return items.flatMap((item) => (item.children?.length ? flattenNav(item.children) : [item]));
}
