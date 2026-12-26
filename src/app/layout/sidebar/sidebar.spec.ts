import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { PermissionKey } from '@core/authorization/permission-keys';
import { NavItem } from '@core/models/nav-item.model';
import { SidebarCollapseService } from './sidebar-collapse.service';
import { SidebarComponent } from './sidebar.component';
import { NAV_ITEMS } from '@layout/navigation/nav.config';
import {
  signInAsOwner,
  tenantAdminWithPermissions,
  tenantAdminWithUnknownPermissions,
} from '../../../testing/session.stub';

@Component({
  standalone: true,
  template: '',
})
class SidebarRouteStubComponent {}

const DASHBOARD_SHOW = 'dashboard.show' satisfies PermissionKey;
const ORDERS_SHOW = 'orders.show' satisfies PermissionKey;
const SETTINGS_MANAGE = 'settings.manage' satisfies PermissionKey;

describe('SidebarComponent', () => {
  const items: readonly NavItem[] = [
    {
      label: 'Dashboard',
      icon: 'ri-dashboard-line',
      route: '/dashboard',
      permission: DASHBOARD_SHOW,
    },
    {
      label: 'My Store',
      icon: 'ri-store-2-line',
      children: [
        {
          label: 'Store settings',
          icon: 'ri-tools-line',
          route: '/settings',
          permission: SETTINGS_MANAGE,
        },
        {
          label: 'Orders',
          icon: 'ri-shopping-bag-line',
          route: '/orders',
          permission: ORDERS_SHOW,
        },
      ],
    },
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SidebarComponent],
      providers: [
        provideRouter([
          { path: 'dashboard', component: SidebarRouteStubComponent },
          { path: 'orders', component: SidebarRouteStubComponent },
          { path: 'orders/:id', component: SidebarRouteStubComponent },
          { path: 'orders-archive', component: SidebarRouteStubComponent },
          { path: 'settings', component: SidebarRouteStubComponent },
        ]),
        {
          provide: TranslateService,
          useValue: {
            translate: (key: string) => () => key,
            instant: (key: string) => key,
            onTranslationRefresh: of(undefined),
          },
        },
      ],
    }).compileComponents();
  });

  function mount(items: readonly NavItem[]): ComponentFixture<SidebarComponent> {
    const fixture = TestBed.createComponent(SidebarComponent);
    fixture.componentRef.setInput('items', items);
    fixture.detectChanges();
    return fixture;
  }

  function render(items: readonly NavItem[]): string {
    return mount(items).nativeElement.textContent as string;
  }

  it('filters items by role and hides a group whose children are all denied', () => {
    TestBed.inject(SessionStore).setTenantAdmin(tenantAdminWithPermissions([DASHBOARD_SHOW]));

    const text = render(items);

    expect(text).toContain('Dashboard');
    expect(text).not.toContain('My Store');
    expect(text).not.toContain('Store settings');
  });

  it('keeps a group when one child is permitted, and drops only the denied child', () => {
    TestBed.inject(SessionStore).setTenantAdmin(tenantAdminWithPermissions([ORDERS_SHOW]));

    const text = render(items);

    expect(text).toContain('My Store');
    expect(text).toContain('Orders');
    expect(text).not.toContain('Store settings');
  });

  it('shows every item for a role granting all permissions', () => {
    signInAsOwner();

    expect(render(items)).toContain('Store settings');
  });

  it('renders nothing at all without a session', () => {
    const text = render(items);

    expect(text).not.toContain('Dashboard');
    expect(text).not.toContain('My Store');
  });

  it('hides restricted sidebar links when the effective permission list is unknown', () => {
    TestBed.inject(SessionStore).setTenantAdmin(tenantAdminWithUnknownPermissions());

    const text = render(items);

    expect(text).not.toContain('Dashboard');
    expect(text).not.toContain('Orders');
  });

  it('renders the real navigation for an owner', () => {
    signInAsOwner();

    expect(render(NAV_ITEMS)).toContain('nav.dashboard');
  });

  describe('multi-level menu', () => {
    const deepItems: readonly NavItem[] = [
      {
        label: 'Sales',
        icon: 'ri-shopping-cart-2-line',
        children: [
          {
            label: 'Payments',
            icon: 'ri-bank-card-2-line',
            children: [
              {
                label: 'Orders',
                icon: 'ri-shopping-bag-line',
                route: '/orders',
                permission: ORDERS_SHOW,
              },
              {
                label: 'Store settings',
                icon: 'ri-tools-line',
                route: '/settings',
                permission: SETTINGS_MANAGE,
              },
            ],
          },
        ],
      },
    ];

    it('renders a third level as a nested panel inside the sub-menu', () => {
      signInAsOwner();

      const host: HTMLElement = mount(deepItems).nativeElement;
      const nested = host.querySelector('.sidebar-sub-menu .sidemenu-item mat-expansion-panel');

      expect(nested).not.toBeNull();
      expect(nested?.querySelector('.sidebar-sub-menu .sidemenu-link')?.textContent?.trim()).toBe(
        'Orders',
      );
    });

    it('drops a sub-group whose every descendant is denied, keeping its siblings', () => {
      TestBed.inject(SessionStore).setTenantAdmin(tenantAdminWithPermissions([ORDERS_SHOW]));

      const text = render(deepItems);

      expect(text).toContain('Sales');
      expect(text).toContain('Payments');
      expect(text).toContain('Orders');
      expect(text).not.toContain('Store settings');
    });

    it('drops the whole branch when no descendant at any depth is permitted', () => {
      TestBed.inject(SessionStore).setTenantAdmin(tenantAdminWithPermissions([DASHBOARD_SHOW]));

      expect(render(deepItems)).not.toContain('Sales');
    });

    /**
     * Opening only the immediate parent would leave the active page hidden
     * inside a collapsed grandparent — the whole ancestor chain must open.
     */
    it('expands every ancestor of the active route', async () => {
      signInAsOwner();
      await TestBed.inject(Router).navigateByUrl('/orders');

      const fixture = mount(deepItems);
      const panels = fixture.nativeElement.querySelectorAll('mat-expansion-panel');

      expect(panels.length).toBe(2);
      for (const panel of panels) {
        expect((panel as HTMLElement).classList).toContain('mat-expanded');
      }
    });
  });

  it('keeps one current link for filtered lists and details, matching whole path segments', async () => {
    signInAsOwner();
    const fixture = mount([
      ...items,
      {
        label: 'Order history',
        icon: 'ri-history-line',
        route: '/orders/history',
        permission: ORDERS_SHOW,
        section: '',
      },
    ]);
    const current = async (url: string): Promise<string[]> => {
      await TestBed.inject(Router).navigateByUrl(url);
      fixture.detectChanges();
      const host: HTMLElement = fixture.nativeElement;
      return Array.from(
        host.querySelectorAll('a[aria-current="page"]'),
        (link) => link.textContent?.trim() ?? '',
      );
    };
    expect(await current('/orders?page=2#filters')).toEqual(['Orders']);
    expect(await current('/orders/42')).toEqual(['Orders']);
    expect(await current('/orders/history')).toEqual(['Order history']);
    expect(await current('/orders-archive')).toEqual([]);
  });

  describe('collapsed rail', () => {
    it('names every link and group header for assistive technology', () => {
      signInAsOwner();

      const host: HTMLElement = mount(items).nativeElement;
      const leaf = host.querySelector('a.sidebar-menu-link');
      const header = host.querySelector('mat-expansion-panel-header');

      expect(leaf?.getAttribute('aria-label')).toBe('Dashboard');
      expect(header?.getAttribute('aria-label')).toBe('My Store');
    });
  });

  describe('mobile drawer', () => {
    let listeners: ((event: { matches: boolean }) => void)[];

    function stubMatchMedia(matches: boolean): void {
      listeners = [];
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        writable: true,
        value: (query: string) => ({
          matches: query === '(max-width: 1199.98px)' ? matches : false,
          media: query,
          addEventListener: (_type: string, listener: (event: { matches: boolean }) => void) =>
            listeners.push(listener),
          removeEventListener: () => undefined,
          // The CDK BreakpointObserver behind matTooltip still uses the legacy pair.
          addListener: () => undefined,
          removeListener: () => undefined,
        }),
      });
    }

    afterEach(() => {
      delete (window as { matchMedia?: unknown }).matchMedia;
    });

    it('keeps a collapsed desktop rail separate from an open drawer across resizes', () => {
      stubMatchMedia(false);
      signInAsOwner();
      const fixture = mount(items);
      const collapse = TestBed.inject(SidebarCollapseService);
      const resize = (matches: boolean): void => {
        listeners.forEach((listener) => listener({ matches }));
        fixture.detectChanges();
      };
      collapse.toggle();
      resize(true);
      expect(fixture.nativeElement.hasAttribute('inert')).toBe(true);
      collapse.toggle();
      fixture.detectChanges();
      expect(fixture.nativeElement.hasAttribute('inert')).toBe(false);
      resize(false);
      expect(collapse.collapsed()).toBe(true);
      resize(true);
      expect(fixture.nativeElement.hasAttribute('inert')).toBe(true);
    });

    it('closes after navigating below 1200px', async () => {
      stubMatchMedia(true);
      signInAsOwner();
      const collapse = TestBed.inject(SidebarCollapseService);
      collapse.toggle();
      mount(items);
      expect(collapse.collapsed()).toBe(true);

      await TestBed.inject(Router).navigateByUrl('/orders');

      expect(collapse.collapsed()).toBe(false);
    });

    it('stays collapsed after navigating on desktop', async () => {
      stubMatchMedia(false);
      signInAsOwner();
      const collapse = TestBed.inject(SidebarCollapseService);
      collapse.toggle();
      mount(items);

      await TestBed.inject(Router).navigateByUrl('/orders');

      expect(collapse.collapsed()).toBe(true);
    });

    it('is inert while off-canvas and shows a scrim while open', () => {
      stubMatchMedia(true);
      signInAsOwner();
      const collapse = TestBed.inject(SidebarCollapseService);
      const fixture = mount(items);
      const host: HTMLElement = fixture.nativeElement;

      expect(host.hasAttribute('inert')).toBe(true);
      expect(host.querySelector('.sidebar-scrim.visible')).toBeNull();

      collapse.toggle();
      fixture.detectChanges();

      expect(host.hasAttribute('inert')).toBe(false);
      expect(host.querySelector('.sidebar-scrim.visible')).not.toBeNull();
      const dialog = host.querySelector('[role="dialog"][aria-modal="true"]');
      expect(dialog?.getAttribute('aria-label')).toBe('nav.primary');
      expect(dialog?.querySelector('button[aria-label="actions.close"]')).toBe(
        document.activeElement,
      );

      (host.querySelector('.sidebar-scrim.visible') as HTMLElement).click();
      fixture.detectChanges();

      expect(collapse.collapsed()).toBe(false);
    });

    it('closes on Escape', () => {
      stubMatchMedia(true);
      signInAsOwner();
      const collapse = TestBed.inject(SidebarCollapseService);
      collapse.toggle();
      const fixture = mount(items);

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      fixture.detectChanges();

      expect(collapse.collapsed()).toBe(false);
    });

    it('never marks the desktop rail inert', () => {
      stubMatchMedia(false);
      signInAsOwner();
      const host: HTMLElement = mount(items).nativeElement;

      expect(host.hasAttribute('inert')).toBe(false);
    });
  });
});
