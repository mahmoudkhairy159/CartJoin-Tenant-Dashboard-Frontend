import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { SupportTicketPriority } from '@domain/enums/support-ticket-priority';
import { SupportTicketStatus } from '@domain/enums/support-ticket-status';
import { SupportTicketDetailComponent } from './support-ticket-detail.component';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

describe('SupportTicketDetailComponent', () => {
  let fixture: ComponentFixture<SupportTicketDetailComponent>;
  let http: HttpTestingController;

  function setUp(): void {
    TestBed.configureTestingModule({
      imports: [SupportTicketDetailComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ id: '3' })),
            queryParamMap: of(convertToParamMap({})),
            snapshot: { paramMap: convertToParamMap({ id: '3' }) },
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    // The owner holds every grant, so the moderation card is present.
    signInAsOwner();
  }

  function expectShow() {
    return http.expectOne((r) => r.url === apiUrl('/support-tickets/3') && r.method === 'GET');
  }

  function render(): void {
    fixture = TestBed.createComponent(SupportTicketDetailComponent);
    fixture.detectChanges();

    expectShow().flush({ success: true, statusCode: 200, data: ticket() });
    fixture.detectChanges();
  }

  /** Nothing is on screen yet, so the loading block is the honest state. */
  it('shows the loading block on the first read', () => {
    setUp();
    fixture = TestBed.createComponent(SupportTicketDetailComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-loading-block')).not.toBeNull();
    expect(fixture.componentInstance.status()).toBe('loading');
    expect(fixture.componentInstance.refreshing()).toBe(false);

    expectShow().flush({ success: true, statusCode: 200, data: ticket() });
  });

  /**
   * The bug this covers: the save has to refetch for the reviewer stamp, and
   * that refetch used to swap the answered ticket for a loading block.
   */
  it('keeps the ticket on screen while the save refetches', () => {
    setUp();
    render();

    fixture.componentInstance.form.patchValue({ response: 'Sorted, thanks.' });
    fixture.componentInstance.submit();

    // The write answers a message, not the ticket.
    http
      .expectOne((r) => r.url === apiUrl('/support-tickets/3') && r.method === 'PUT')
      .flush({ success: true, statusCode: 200, message: 'Updated' });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-loading-block')).toBeNull();
    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.refreshing()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Late delivery');

    expectShow().flush({
      success: true,
      statusCode: 200,
      data: { ...ticket(), response: 'Sorted, thanks.' },
    });
    fixture.detectChanges();

    expect(fixture.componentInstance.refreshing()).toBe(false);
    expect(fixture.componentInstance.record()?.response).toBe('Sorted, thanks.');
  });
});

function ticket(): Record<string, unknown> {
  return {
    id: 3,
    subject: 'Late delivery',
    description: 'The order never arrived.',
    image_url: null,
    status: SupportTicketStatus.SUBMITTED,
    status_label: 'Submitted',
    priority: SupportTicketPriority.NORMAL,
    priority_label: 'Normal',
    response: null,
    creator: { id: 11, type: 'User' },
    reviewed_by: null,
    reviewed_at: null,
    created_at: '2026-02-01T09:00:00.000000Z',
    updated_at: null,
  };
}
