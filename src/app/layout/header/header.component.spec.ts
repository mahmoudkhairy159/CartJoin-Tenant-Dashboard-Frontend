import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatMenuTrigger } from '@angular/material/menu';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';

import { MyNotification } from '@features/notifications/models/notification.model';
import {
  NotificationTransportStatus,
  PollingNotificationTransport,
} from '@features/notifications/services/notification-transport';
import { NavSearchComponent } from '@layout/nav-search/nav-search.component';
import { signInAsOwner, signInWith } from '../../../testing/session.stub';
import { provideTranslateStub } from '../../../testing/translate.stub';
import { APP_SHORTCUT_LIMIT, HeaderComponent } from './header.component';

describe('HeaderComponent', () => {
  let fixture: ComponentFixture<HeaderComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HeaderComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        {
          provide: PollingNotificationTransport,
          useValue: {
            notifications: signal<readonly MyNotification[]>([]),
            unreadCount: signal(0),
            status: signal<NotificationTransportStatus>('idle'),
            paused: signal(false),
            start: vi.fn(),
            stop: vi.fn(),
            refresh: vi.fn(),
            markAsRead: vi.fn(),
            markAllAsRead: vi.fn(),
          },
        },
      ],
    }).compileComponents();
  });

  function render(): void {
    fixture = TestBed.createComponent(HeaderComponent);
    fixture.detectChanges();
  }

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  describe('apps launcher', () => {
    it('caps the shortcuts at the first few permitted pages, in nav order', () => {
      signInAsOwner();
      render();

      const shortcuts = fixture.componentInstance.appShortcuts();
      expect(shortcuts.length).toBe(APP_SHORTCUT_LIMIT);
      expect(shortcuts[0]?.route).toBe('/dashboard');
      expect(new Set(shortcuts.map((item) => item.route)).size).toBe(APP_SHORTCUT_LIMIT);
    });

    it('still filters by permission before capping', () => {
      signInWith([]);
      render();

      const shortcuts = fixture.componentInstance.appShortcuts();
      expect(shortcuts.length).toBeLessThan(APP_SHORTCUT_LIMIT);
      expect(shortcuts.every((item) => item.permission === undefined)).toBe(true);
    });

    it('closes the menu and hands focus to the nav search from the footer', () => {
      signInAsOwner();
      render();
      const search = fixture.debugElement.query(By.directive(NavSearchComponent))
        .componentInstance as NavSearchComponent;
      const focus = vi.spyOn(search, 'focus');
      const appsTrigger = fixture.debugElement
        .query(By.css('button[aria-label="nav.apps"]'))
        .injector.get(MatMenuTrigger);

      appsTrigger.openMenu();
      fixture.detectChanges();
      expect(appsTrigger.menuOpen).toBe(true);
      const footer = document.querySelector<HTMLButtonElement>('[data-testid="apps-menu-search"]');
      expect(footer).not.toBeNull();

      footer!.click();
      fixture.detectChanges();

      expect(focus).toHaveBeenCalledTimes(1);
      expect(appsTrigger.menuOpen).toBe(false);
    });
  });

  describe('date chip', () => {
    it('is a <time> with a machine-readable datetime and the full date as its label', () => {
      signInAsOwner();
      render();

      const chip = host().querySelector('[data-testid="header-date"]') as HTMLElement;
      expect(chip.tagName).toBe('TIME');
      expect(chip.getAttribute('datetime')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(chip.getAttribute('aria-label')).toBe(fixture.componentInstance.fullDate());
      expect(chip.getAttribute('aria-label')).not.toBe('');
    });
  });

  describe('profile trigger', () => {
    it('keeps an accessible name when the responsive layout hides the profile text', () => {
      signInAsOwner();
      render();

      const trigger = host().querySelector('[data-testid="profile-trigger"]') as HTMLButtonElement;
      expect(trigger.hasAttribute('mat-button')).toBe(true);
      expect(trigger.hasAttribute('mat-icon-button')).toBe(false);
      expect(trigger.getAttribute('aria-label')).toBe('Tenant Admin 1');
      expect(trigger.getAttribute('aria-haspopup')).toBe('menu');
      expect(trigger.getAttribute('aria-expanded')).toBe('false');
      expect(trigger.textContent).toContain('Tenant Admin 1');
      expect(trigger.textContent).toContain('Operator');
    });
  });
});
