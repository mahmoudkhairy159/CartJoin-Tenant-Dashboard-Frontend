import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter, Router } from '@angular/router';

import { ToastService } from '@core/notifications/toast.service';
import { provideActivatedRouteStub } from '../../../../../testing/activated-route.stub';
import { apiUrl } from '../../../../../testing/api-url';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { BannerFormComponent } from './banner-form.component';

describe('Tenant BannerFormComponent', () => {
  it('submits from the create route without a tenant query parameter or payload field', () => {
    TestBed.configureTestingModule({
      imports: [BannerFormComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideActivatedRouteStub(),
        provideTranslateStub(),
        { provide: ToastService, useValue: { success: vi.fn() } },
      ],
    });
    const router = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(BannerFormComponent);
    fixture.detectChanges();

    const end = '2026-09-10T11:00';
    fixture.componentInstance.form.patchValue({
      en: { title: 'Homepage campaign' },
      ar: { title: 'حملة الصفحة الرئيسية' },
      link_url: '/shop?campaign=homepage',
      ends_at: end,
    });
    fixture.componentInstance.submit();

    const http = TestBed.inject(HttpTestingController);
    const request = http.expectOne({ method: 'POST', url: apiUrl('/banners') });
    expect(request.request.body).not.toHaveProperty('tenant_id');
    expect(request.request.body).toMatchObject({
      draft: 1,
      link_url: '/shop?campaign=homepage',
      starts_at: null,
      ends_at: new Date(end).toISOString(),
    });
    request.flush({ success: true, statusCode: 201, message: 'Banner created' });

    expect(router).toHaveBeenCalledWith(['/banners']);
    http.verify();
  });
});
