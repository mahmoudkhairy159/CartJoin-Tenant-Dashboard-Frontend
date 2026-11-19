import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { CommissionRuleStatus } from '@domain/enums/commission-rule-status';
import { CommissionRuleType } from '@domain/enums/commission-rule-type';
import { CommissionRuleFormComponent } from './commission-rule-form.component';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

describe('CommissionRuleFormComponent', () => {
  let fixture: ComponentFixture<CommissionRuleFormComponent>;
  let http: HttpTestingController;

  function setUp(id: string | null, bulk = false): void {
    TestBed.configureTestingModule({
      imports: [CommissionRuleFormComponent],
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
            snapshot: { paramMap: convertToParamMap(id ? { id } : {}), data: { bulk } },
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    signInAsOwner();

    fixture = TestBed.createComponent(CommissionRuleFormComponent);
    fixture.detectChanges();
  }

  /**
   * The reason this spec exists. `withValidator` rejects a payload with more
   * than one scope column, on a synthetic `scope` field that matches no
   * control — so the form must never be able to build one.
   */
  it('sends exactly one scope column, never two', () => {
    setUp(null);

    // Fill a vendor, then switch scope: the vendor id must be dropped.
    fixture.componentInstance.selectScope('vendor');
    fixture.componentInstance.form.patchValue({ vendor_id: 4, value: '12.50' });
    fixture.componentInstance.selectScope('category');
    fixture.componentInstance.form.patchValue({ category_id: 9 });
    fixture.componentInstance.submit();

    const body = http.expectOne((r) => r.url === apiUrl('/commission-rules') && r.method === 'POST')
      .request.body as Record<string, unknown>;

    expect(body['category_id']).toBe(9);
    expect(body['vendor_id']).toBeNull();
    expect(body['product_id']).toBeNull();
    expect(Object.keys(body)).not.toContain('tenant_id');
  });

  /** The tenant-wide rule is the one with no scope id at all. */
  it('sends three nulls for a store-wide rule', () => {
    setUp(null);

    fixture.componentInstance.form.patchValue({ value: '10.00' });
    fixture.componentInstance.submit();

    const body = http.expectOne((r) => r.url === apiUrl('/commission-rules') && r.method === 'POST')
      .request.body as Record<string, unknown>;

    expect(body['vendor_id']).toBeNull();
    expect(body['category_id']).toBeNull();
    expect(body['product_id']).toBeNull();
    expect(body['type']).toBe(CommissionRuleType.PERCENTAGE);
  });

  it('refuses to submit a scoped rule with no id chosen', () => {
    setUp(null);

    fixture.componentInstance.selectScope('vendor');
    fixture.componentInstance.form.patchValue({ value: '10.00' });
    fixture.componentInstance.submit();

    http.expectNone((r) => r.url === apiUrl('/commission-rules'));
    expect(fixture.componentInstance.formError()).toBe(
      'commissions.rules.form.errors.scopeRequired',
    );
  });

  /** A rule's scope kind is derived: the API has no field that states it. */
  it('derives the scope kind when loading an existing rule', () => {
    setUp('9');

    http
      .expectOne((r) => r.url === apiUrl('/commission-rules/9') && r.method === 'GET')
      .flush({
        success: true,
        statusCode: 200,
        data: {
          id: 9,
          vendor_id: null,
          product_id: 77,
          category_id: null,
          type: CommissionRuleType.FIXED,
          type_label: 'Fixed amount',
          value: '5.00',
          priority: 10,
          status: CommissionRuleStatus.INACTIVE,
          status_label: 'Inactive',
          created_at: null,
          updated_at: null,
        },
      });
    fixture.detectChanges();

    expect(fixture.componentInstance.scopeKind()).toBe('product');
    expect(fixture.componentInstance.form.controls.product_id.value).toBe(77);
    expect(fixture.componentInstance.form.controls.value.value).toBe('5.00');
  });

  it('rejects a value that is not an unsigned decimal', () => {
    setUp(null);

    fixture.componentInstance.form.patchValue({ value: '-5.00' });
    fixture.componentInstance.submit();

    http.expectNone((r) => r.url === apiUrl('/commission-rules'));
  });

  it('saves a batch only once with currency-scoped terms and UTC windows', () => {
    setUp(null, true);
    const page = fixture.componentInstance;
    page.selectScope('vendor');
    page.form.patchValue({
      type: CommissionRuleType.PERCENTAGE,
      value: '8.50',
      currency_id: 3,
      fixed_amount: '2.00',
      minimum_amount: '5.00',
      vendor_id: 8,
      effective_from: '2099-01-01T00:00',
      effective_until: '2099-02-01T00:00:10',
      replaces_rule_id: 6,
    });

    page.submit();
    http.expectNone(apiUrl('/commission-rules/bulk'));
    page.form.patchValue({ vendor_id: 10, replaces_rule_id: null });
    page.submit();
    page.applyBatch();

    const req = http.expectOne(apiUrl('/commission-rules/bulk'));
    expect(req.request.method).toBe('POST');
    expect(req.request.body.rules).toEqual([
      expect.objectContaining({
        vendor_id: 8,
        replaces_rule_id: 6,
        type: 'percentage',
        value: '8.50',
        currency_id: 3,
        fixed_amount: '2.00',
        minimum_amount: '5.00',
        effective_from: '2099-01-01T00:00:00Z',
        effective_until: '2099-02-01T00:00:10Z',
      }),
      expect.objectContaining({ vendor_id: 10, currency_id: 3 }),
    ]);
    http.expectNone(apiUrl('/commission-rules'));
  });

  it('requires currency for a new fixed amount and is ready to retry after validation', () => {
    setUp(null);
    const page = fixture.componentInstance;
    page.form.patchValue({ type: CommissionRuleType.FIXED, value: '10.00' });
    page.submit();
    http.expectNone(apiUrl('/commission-rules'));
    expect(page.busy()).toBe(false);
    expect(page.formError()).toBe('commissions.rules.form.errors.currencyRequired');

    page.form.patchValue({ currency_id: 3 });
    page.submit();
    const req = http.expectOne(apiUrl('/commission-rules'));
    expect(req.request.body).toMatchObject({ type: 'fixed', value: '10.00', currency_id: 3 });
  });
});
