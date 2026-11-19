import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PermissionKey } from '@core/authorization/permission-keys';
import { PAYMENT_PERMISSIONS } from '@features/payments/payments.permissions';
import { apiUrl } from '../../../../../testing/api-url';
import { signInWith, tenantAdminWithPermissions } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { SHIPPING_PROVIDER_PERMISSIONS } from '../../shipping-providers.permissions';
import { COD_STATEMENT_COLUMNS, CodStatementResult } from './cod-statement';
import { CodStatementsComponent } from './cod-statements.component';

describe('COD statement review', () => {
  const path = '/shipping-providers/bosta/statements';
  const reconcile = SHIPPING_PROVIDER_PERMISSIONS.reconcileCod;
  const statementFile = (reference: string) =>
    ({
      size: 100,
      text: async () =>
        `${COD_STATEMENT_COLUMNS.join(',')}\n2,17,${reference},Line-1,00042,2026-11-19,EGP,transfer,499.99`,
    }) as File;
  const result: CodStatementResult = {
    version: 2,
    binding_id: 17,
    statement_reference: 'ABC',
    batch_id: null,
    replayed: false,
    recheck_available: false,
    rows: [],
    reviews: [
      {
        tracking_number: '00042',
        booking_id: 9,
        shipment_id: 11,
        order_id: 12,
        payment_id: 13,
        currency: 'EGP',
        expected_amount: '500.00',
        transfer_amount: '499.99',
        variance_amount: '-0.01',
        reason: 'transfer_short',
      },
    ],
  };

  it('imports the exact previewed selection and shows the saved batch', async () => {
    await TestBed.configureTestingModule({
      imports: [CodStatementsComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    })
      .overrideComponent(CodStatementsComponent, { set: { template: '', imports: [] } })
      .compileComponents();
    signInWith([reconcile]);
    const component = TestBed.createComponent(CodStatementsComponent).componentInstance;
    const http = TestBed.inject(HttpTestingController);
    await component.chooseFile(statementFile('ABC'));
    component.importStatement();
    http.expectNone(apiUrl(path));

    component.preview();
    const preview = http.expectOne(apiUrl(`${path}/preview`));
    expect(preview.request.method).toBe('POST');
    expect(preview.request.body.rows[0].amount).toBe('499.99');
    preview.flush({ data: result, success: true, statusCode: 200 });
    expect(component.reasonSummary()).toEqual([['transfer_short', 1]]);
    expect(component.result()?.reviews[0]?.variance_amount).toBe('-0.01');
    expect(component.canImport()).toBe(true);
    component.importStatement();
    const save = http.expectOne(apiUrl(path));
    expect(save.request.method).toBe('POST');
    expect(save.request.body).toEqual(preview.request.body);
    save.flush({
      data: { ...result, batch_id: 17, recheck_available: true },
      success: true,
      statusCode: 200,
    });
    expect(component.result()?.batch_id).toBe(17);
    expect(component.canImport()).toBe(false);
    component.recheck();
    const recheck = http.expectOne(apiUrl(`${path}/17/recheck`));
    expect(recheck.request.method).toBe('POST');
    expect(recheck.request.body).toBeNull();
    recheck.flush({
      data: { ...result, batch_id: 17, reviews: [] },
      success: true,
      statusCode: 200,
    });
    expect(component.rechecked()).toBe(true);
    expect(component.reasonSummary()).toEqual([]);
    component.recheck();
    http.expectNone(apiUrl(`${path}/17/recheck`));
    http.verify();
  });

  it('discards a preview if a different file is selected', async () => {
    await TestBed.configureTestingModule({
      imports: [CodStatementsComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    })
      .overrideComponent(CodStatementsComponent, { set: { template: '', imports: [] } })
      .compileComponents();
    signInWith([reconcile]);
    const component = TestBed.createComponent(CodStatementsComponent).componentInstance;
    const http = TestBed.inject(HttpTestingController);
    await component.chooseFile(statementFile('ABC'));
    component.preview();
    const preview = http.expectOne(apiUrl(`${path}/preview`));
    await component.chooseFile(statementFile('DEF'));
    expect(preview.cancelled).toBe(true);
    expect(component.canImport()).toBe(false);
    expect(component.result()).toBeNull();
    expect(component.statement()?.statement_reference).toBe('DEF');
    http.verify();
  });

  it('never submits a statement carried over from a different tenant session', async () => {
    await TestBed.configureTestingModule({
      imports: [CodStatementsComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    })
      .overrideComponent(CodStatementsComponent, { set: { template: '', imports: [] } })
      .compileComponents();
    const session = signInWith([reconcile]);
    session.setTenantAdmin({ ...tenantAdminWithPermissions([reconcile]), tenant_id: 7 });
    const fixture = TestBed.createComponent(CodStatementsComponent);
    const component = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    await component.chooseFile(statementFile('ABC'));
    component.preview();
    const preview = http.expectOne(apiUrl(`${path}/preview`));

    session.setTenantAdmin({ ...tenantAdminWithPermissions([reconcile]), tenant_id: 14 });
    preview.flush({ data: result, success: true, statusCode: 200 });
    component.preview();
    component.importStatement();
    http.expectNone(apiUrl(`${path}/preview`));
    http.expectNone(apiUrl(path));
    fixture.detectChanges();
    expect(component.statement()).toBeNull();
    expect(component.result()).toBeNull();
    http.verify();
  });

  it('clears a previous operator’s COD evidence and cancels their request in the same tenant', async () => {
    await TestBed.configureTestingModule({
      imports: [CodStatementsComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    })
      .overrideComponent(CodStatementsComponent, { set: { template: '', imports: [] } })
      .compileComponents();
    const session = signInWith([reconcile]);
    const fixture = TestBed.createComponent(CodStatementsComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    await component.chooseFile(statementFile('ABC'));
    component.preview();
    http
      .expectOne(apiUrl(`${path}/preview`))
      .flush({ data: result, success: true, statusCode: 200 });
    component.importStatement();
    const imported = http.expectOne(apiUrl(path));

    session.setTenantAdmin({ ...tenantAdminWithPermissions([reconcile]), id: 2 });
    expect(component.statement()).toBeNull();
    expect(component.result()).toBeNull();
    fixture.detectChanges();
    expect(imported.cancelled).toBe(true);

    session.setTenantAdmin({ ...tenantAdminWithPermissions([]), id: 2 });
    await component.chooseFile(statementFile('DEF'));
    component.preview();
    expect(component.statement()).toBeNull();
    http.expectNone(apiUrl(`${path}/preview`));
    http.verify();
  });

  it('links to the exact payment on both evidence tables only with the payment read grant', async () => {
    await TestBed.configureTestingModule({
      imports: [CodStatementsComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideTranslateStub(),
      ],
    }).compileComponents();

    const session = signInWith([reconcile]);
    const role = (...permissions: PermissionKey[]) =>
      session.setTenantAdmin({
        ...tenantAdminWithPermissions([reconcile, ...permissions]),
        tenant_id: 17,
      });
    role();
    const fixture = TestBed.createComponent(CodStatementsComponent);
    fixture.componentInstance.result.set({
      ...result,
      rows: [
        {
          line_reference: 'Line-2',
          tracking_number: '00084',
          occurred_at: '2026-11-19',
          currency: 'EGP',
          type: 'transfer',
          amount: '42.00',
          disposition: 'matched',
          booking_id: 18,
          shipment_id: 22,
          order_id: 23,
          payment_id: 24,
          reason: null,
        },
      ],
    });
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    for (const id of [13, 24]) {
      expect(host.querySelector(`a[href="/payments?paymentId=${id}"]`)).toBeNull();
      expect(host.textContent).toContain(`#${id}`);
    }

    role(PAYMENT_PERMISSIONS.show);
    fixture.detectChanges();
    for (const id of [13, 24]) {
      expect(host.querySelector(`a[href="/payments?paymentId=${id}"]`)?.textContent).toBe(`#${id}`);
    }
  });
});
