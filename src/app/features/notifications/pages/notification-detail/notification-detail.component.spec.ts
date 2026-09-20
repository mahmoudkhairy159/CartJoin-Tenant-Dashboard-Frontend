import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { NotificationDetailComponent } from './notification-detail.component';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

describe('NotificationDetailComponent', () => {
  let fixture: ComponentFixture<NotificationDetailComponent>;
  let http: HttpTestingController;

  function setUp(): void {
    TestBed.configureTestingModule({
      imports: [NotificationDetailComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ id: '7' })),
            queryParamMap: of(convertToParamMap({})),
            snapshot: { paramMap: convertToParamMap({ id: '7' }) },
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    // Notifications carry no permission gate at all, so the owner fixture only
    // stands in for "signed in".
    signInAsOwner();
    fixture = TestBed.createComponent(NotificationDetailComponent);
  }

  function flushShow(): void {
    http
      .expectOne((r) => r.url === apiUrl('/notifications/7') && r.method === 'GET')
      .flush({ success: true, statusCode: 200, data: notification() });
    fixture.detectChanges();
  }

  /** Nothing is on screen yet, so the loading block is the honest state. */
  it('shows the loading block on first load', () => {
    setUp();
    fixture.detectChanges();

    expect(fixture.componentInstance.status()).toBe('loading');
    expect(fixture.nativeElement.querySelector('app-loading-block')).not.toBeNull();

    flushShow();
    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.refreshing()).toBe(false);
  });

  /**
   * The reason this spec exists: acknowledging a message used to swap the whole
   * record for a loading block, losing the reader's place mid-read.
   */
  it('keeps the message on screen while it is being marked read', () => {
    setUp();
    fixture.detectChanges();
    flushShow();

    fixture.componentInstance.markAsRead();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-loading-block')).toBeNull();
    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.refreshing()).toBe(true);
    // The record itself is still rendered, merely dimmed.
    expect(fixture.nativeElement.querySelector('app-detail-tabs')).not.toBeNull();
    expect(fixture.componentInstance.record()?.id).toBe(7);

    http
      .expectOne((r) => r.url === apiUrl('/notifications/7/mark-as-read') && r.method === 'POST')
      .flush({ success: true, statusCode: 200, data: { ...notification(), is_read: true } });
    fixture.detectChanges();

    expect(fixture.componentInstance.refreshing()).toBe(false);
    expect(fixture.componentInstance.status()).toBe('ready');
  });

  /** A plain re-read dims rather than collapses, for the same reason. */
  it('dims instead of collapsing on a refetch', () => {
    setUp();
    fixture.detectChanges();
    flushShow();

    fixture.componentInstance.reload();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-loading-block')).toBeNull();
    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.refreshing()).toBe(true);

    flushShow();
    expect(fixture.componentInstance.refreshing()).toBe(false);
  });
});

function notification(): Record<string, unknown> {
  return {
    id: 7,
    title: 'Stock is low',
    message: 'Two variants fell below their reorder point.',
    type: 'inventory',
    channel: 'database',
    status: 'sent',
    data: { url: '/inventory' },
    is_read: false,
    read_at: null,
    sent_at: '2026-02-01T09:00:00.000000Z',
    created_at: '2026-02-01T09:00:00.000000Z',
  };
}
