import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { AuditLogDetailComponent } from './audit-log-detail.component';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

describe('AuditLogDetailComponent', () => {
  let fixture: ComponentFixture<AuditLogDetailComponent>;
  let http: HttpTestingController;

  function setUp(): void {
    TestBed.configureTestingModule({
      imports: [AuditLogDetailComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ id: '12' })),
            queryParamMap: of(convertToParamMap({})),
            snapshot: { paramMap: convertToParamMap({ id: '12' }) },
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    signInAsOwner();
  }

  function expectShow() {
    return http.expectOne((r) => r.url === apiUrl('/audit-logs/12') && r.method === 'GET');
  }

  /** Nothing is on screen yet, so the loading block is the whole page. */
  it('shows the loading block on the first read', () => {
    setUp();
    fixture = TestBed.createComponent(AuditLogDetailComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.status()).toBe('loading');
    expect(fixture.nativeElement.querySelector('app-loading-block')).not.toBeNull();

    expectShow().flush({ success: true, statusCode: 200, data: auditLog() });
  });

  /**
   * The reason this spec exists: a re-read of the record already on screen
   * dims the body instead of collapsing it back into the loading block.
   */
  it('keeps the record on screen while it refreshes', () => {
    setUp();
    fixture = TestBed.createComponent(AuditLogDetailComponent);
    fixture.detectChanges();
    expectShow().flush({ success: true, statusCode: 200, data: auditLog() });
    fixture.detectChanges();

    fixture.componentInstance.reload();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-loading-block')).toBeNull();
    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.refreshing()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Updated the product');

    expectShow().flush({ success: true, statusCode: 200, data: auditLog() });
    fixture.detectChanges();

    expect(fixture.componentInstance.refreshing()).toBe(false);
    expect(fixture.componentInstance.status()).toBe('ready');
  });
});

function auditLog(): Record<string, unknown> {
  return {
    id: 12,
    log_name: 'default',
    description: 'Updated the product',
    event: 'updated',
    batch_uuid: null,
    subject_type: 'Modules\\Product\\App\\Models\\Product',
    subject_id: 4,
    causer_type: null,
    causer_id: null,
    properties: { attributes: { name: 'After' }, old: { name: 'Before' } },
    created_at: '2026-02-01T09:00:00.000000Z',
    updated_at: null,
  };
}
