import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';

import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { SettlementExceptionsComponent } from './settlement-exceptions.component';

describe('SettlementExceptionsComponent', () => {
  it('keeps the next case selected if an earlier review finishes after navigation', () => {
    const params = new BehaviorSubject(convertToParamMap({ id: '4' }));
    TestBed.configureTestingModule({
      imports: [SettlementExceptionsComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: ActivatedRoute, useValue: { paramMap: params } },
      ],
    });
    signInAsOwner();

    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(SettlementExceptionsComponent);
    const page = fixture.componentInstance;
    const response = (id: number, status: string) => ({
      success: true,
      statusCode: 200,
      data: { id, reason_label: 'Missing refund evidence', status, status_label: status },
    });

    http.expectOne(apiUrl('/settlement-exceptions/4')).flush(response(4, 'open'));
    page.form.controls.note.setValue('  ');
    page.review('recheck');
    http.expectNone(apiUrl('/settlement-exceptions/4/review'));

    page.form.controls.note.setValue('  Refund proof attached  ');
    page.review('recheck');
    const review = http.expectOne(apiUrl('/settlement-exceptions/4/review'));
    expect(review.request.body).toEqual({ action: 'recheck', note: 'Refund proof attached' });

    params.next(convertToParamMap({ id: '5' }));
    http.expectOne(apiUrl('/settlement-exceptions/5')).flush(response(5, 'open'));
    review.flush(response(4, 'resolved'));

    expect(page.detail()?.id).toBe(5);
    expect(page.detail()?.status).toBe('open');
    expect(page.busy()).toBe(false);
    http.verify();
  });
});
