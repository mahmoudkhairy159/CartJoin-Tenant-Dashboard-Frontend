import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';

import { MyNotification } from '@features/notifications/models/notification.model';
import {
  NotificationTransportStatus,
  PollingNotificationTransport,
} from '@features/notifications/services/notification-transport';
import { provideTranslateStub } from '../../../testing/translate.stub';
import { NotificationBellComponent } from './notification-bell.component';

describe('NotificationBellComponent', () => {
  let fixture: ComponentFixture<NotificationBellComponent>;
  const notifications = signal<readonly MyNotification[]>([]);
  const unreadCount = signal(0);
  const status = signal<NotificationTransportStatus>('idle');

  beforeEach(async () => {
    notifications.set([]);
    unreadCount.set(0);
    status.set('idle');

    await TestBed.configureTestingModule({
      imports: [NotificationBellComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        {
          provide: PollingNotificationTransport,
          useValue: {
            notifications,
            unreadCount,
            status,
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

    fixture = TestBed.createComponent(NotificationBellComponent);
    fixture.detectChanges();
  });

  function trigger(): HTMLButtonElement {
    return (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="notification-bell"]',
    ) as HTMLButtonElement;
  }

  function open(): void {
    trigger().click();
    fixture.detectChanges();
  }

  it('labels the trigger plainly while nothing is unread', () => {
    expect(trigger().getAttribute('aria-label')).toBe('nav.notifications');
  });

  it('folds the unread count into the trigger label', () => {
    unreadCount.set(3);
    fixture.detectChanges();

    // The stub echoes the key; the real catalogue interpolates `{{count}}`.
    expect(trigger().getAttribute('aria-label')).toBe('nav.notificationsWithCount');
  });

  it('shows a skeleton, not the empty state, until the first page answers', () => {
    status.set('loading');
    open();

    expect(document.querySelector('[data-testid="notification-bell-loading"]')).not.toBeNull();
    expect(document.querySelector('app-skeleton')).not.toBeNull();
    expect(document.body.textContent).not.toContain('nav.noNotifications');
  });

  it('shows the empty state once the first page answers with nothing', () => {
    status.set('ready');
    open();

    expect(document.querySelector('[data-testid="notification-bell-loading"]')).toBeNull();
    expect(document.body.textContent).toContain('nav.noNotifications');
  });

  it('keeps existing rows visible while a later refresh is in flight', () => {
    notifications.set([
      {
        id: 1,
        title: 'Order placed',
        message: 'A new order arrived',
        is_read: false,
        created_at: '2026-09-01T09:00:00+00:00',
      } as unknown as MyNotification,
    ]);
    status.set('loading');
    open();

    expect(document.querySelector('[data-testid="notification-bell-loading"]')).toBeNull();
    expect(document.body.textContent).toContain('Order placed');
  });
});
