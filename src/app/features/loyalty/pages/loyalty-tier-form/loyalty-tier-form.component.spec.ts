import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { LoyaltyQualificationMetric } from '@domain/enums/loyalty-qualification-metric';
import { LoyaltyTierFormComponent } from './loyalty-tier-form.component';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

const TIER_UUID = '9c8b7a6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d';

describe('LoyaltyTierFormComponent', () => {
  let fixture: ComponentFixture<LoyaltyTierFormComponent>;
  let http: HttpTestingController;

  function setUp(id: string | null): void {
    TestBed.configureTestingModule({
      imports: [LoyaltyTierFormComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap(id ? { id } : {})),
            snapshot: { paramMap: convertToParamMap(id ? { id } : {}) },
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    signInAsOwner();

    fixture = TestBed.createComponent(LoyaltyTierFormComponent);
    fixture.detectChanges();
  }

  function flushTier(): void {
    http
      .expectOne((r) => r.url === apiUrl(`/loyalty/tiers/${TIER_UUID}`) && r.method === 'GET')
      .flush({
        success: true,
        statusCode: 200,
        data: {
          public_id: TIER_UUID,
          code: 'GOLD',
          // A **key string** on this route, an integer in the list.
          qualification_metric: 'rolling_points',
          threshold_value: 500,
          evaluation_window_days: 365,
          grace_period_days: 30,
          earn_multiplier_numerator: 3,
          earn_multiplier_denominator: 2,
          benefit_codes: ['FREE_SHIP', 'EARLY_ACCESS'],
          effective_from: '2026-01-01T00:00:00.000000Z',
          effective_to: null,
          translations: [
            { locale: 'en', name: 'Gold', description: 'Top tier' },
            { locale: 'ar', name: 'ذهبي', description: null },
          ],
        },
      });
    fixture.detectChanges();
  }

  /**
   * The reason this spec exists. `translations` is a **row list** keyed by
   * locale, not the locale map the rest of this surface uses, and a locale
   * left without a name must not be sent — `translations.*.name` is required
   * per row.
   */
  it('converts the locale tabs into the row list the API wants', () => {
    setUp(null);

    fixture.componentInstance.form.patchValue({
      code: 'SILVER',
      threshold_value: 100,
      en: { name: 'Silver', description: 'Mid tier' },
      ar: { name: '', description: '' },
    });
    fixture.componentInstance.submit();

    const body = http.expectOne((r) => r.url === apiUrl('/loyalty/tiers') && r.method === 'POST')
      .request.body as Record<string, unknown>;

    expect(body['translations']).toEqual([
      { locale: 'en', name: 'Silver', description: 'Mid tier' },
    ]);
    expect(body['qualification_metric']).toBe(LoyaltyQualificationMetric.ROLLING_POINTS);
    expect(Object.keys(body)).not.toContain('tenant_id');
  });

  it('refuses to submit a tier with no name in any language', () => {
    setUp(null);

    fixture.componentInstance.form.patchValue({
      code: 'SILVER',
      en: { name: '', description: '' },
      ar: { name: '', description: '' },
    });
    fixture.componentInstance.submit();

    http.expectNone((r) => r.url === apiUrl('/loyalty/tiers'));
    expect(fixture.componentInstance.formError()).toBe(
      'loyalty.tiers.form.errors.translationRequired',
    );
  });

  it('splits the benefit codes and drops duplicates', () => {
    setUp(null);

    fixture.componentInstance.form.patchValue({
      code: 'SILVER',
      benefit_codes: 'FREE_SHIP, EARLY_ACCESS ,FREE_SHIP,',
      en: { name: 'Silver', description: '' },
    });
    fixture.componentInstance.submit();

    const body = http.expectOne((r) => r.url === apiUrl('/loyalty/tiers') && r.method === 'POST')
      .request.body as Record<string, unknown>;

    expect(body['benefit_codes']).toEqual(['FREE_SHIP', 'EARLY_ACCESS']);
  });

  it('loads an existing tier into the locale tabs', () => {
    setUp(TIER_UUID);
    flushTier();

    expect(fixture.componentInstance.form.controls.code.value).toBe('GOLD');
    expect(fixture.componentInstance.form.controls.en.controls.name.value).toBe('Gold');
    expect(fixture.componentInstance.form.controls.ar.controls.name.value).toBe('ذهبي');
    expect(fixture.componentInstance.form.controls.benefit_codes.value).toBe(
      'FREE_SHIP, EARLY_ACCESS',
    );
    expect(fixture.componentInstance.form.controls.effective_from.value).toBe('2026-01-01');
    expect(fixture.componentInstance.storedMetric()).toBe('rolling_points');
  });

  /**
   * The show route returns the metric as a key string and offers no mapping
   * back to its integer, so sending the control's default would silently
   * rewrite the tier's qualification rule. Every update field is `sometimes`.
   */
  it('omits the qualification metric on update rather than guessing it', () => {
    setUp(TIER_UUID);
    flushTier();

    fixture.componentInstance.submit();

    const body = http.expectOne(
      (r) => r.url === apiUrl(`/loyalty/tiers/${TIER_UUID}`) && r.method === 'PUT',
    ).request.body as Record<string, unknown>;

    expect(Object.keys(body)).not.toContain('qualification_metric');
    // `sort_order` is not returned either, so it is only sent when typed.
    expect(Object.keys(body)).not.toContain('sort_order');
    expect(body['code']).toBe('GOLD');
  });
});
