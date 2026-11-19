import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { apiUrl } from '../../../../../testing/api-url';
import { signInWith, tenantAdminWithPermissions } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { InvoiceSequenceException } from '../../services/invoice-sequence.models';
import { InvoiceSequenceFindingsComponent } from './invoice-sequence-findings.component';

describe('InvoiceSequenceFindingsComponent', () => {
  let fixture: ComponentFixture<InvoiceSequenceFindingsComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [InvoiceSequenceFindingsComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTranslateStub(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function render() {
    fixture = TestBed.createComponent(InvoiceSequenceFindingsComponent);

    fixture.detectChanges();
  }

  it('reads actual findings and opens only the exact visible source', () => {
    signInWith(['invoice-sequences.show']);
    render();
    const request = http.expectOne((req) => req.url === apiUrl('/invoice-sequences/exceptions'));
    expect(request.request.params.get('tenant_id')).toBe(null);
    expect(request.request.params.get('page')).toBe('1');

    const missing = {
      ...finding(),
      id: 4,
      kind: 'missing_range',
      ordinal_from: 2,
      ordinal_to: 2,
      document_type: null,
      document_id: null,
      document_number: null,
    };
    const stray = finding();
    request.flush(envelope(audit([missing, stray])));
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('invoices.sequences.kind.missingRange');
    expect(fixture.nativeElement.textContent).toContain('invoices.sequences.kind.outOfRange');
    expect(fixture.nativeElement.textContent).toContain('CN-TEST-3');
    expect(fixture.nativeElement.querySelector('[data-testid="sequence-findings-snapshot"]')?.textContent)
      .toContain('12:45:00');
    const items = fixture.componentInstance.data()?.items ?? [];
    const source = items.find((row) => row.id === stray.id)!;
    fixture.componentInstance.showDocument(source);
    fixture.detectChanges();

    const detail = http.expectOne(
      (req) => req.url === apiUrl('/invoice-sequences/documents/credit_note/17'),
    );
    expect(detail.request.params.get('tenant_id')).toBe(null);
    detail.flush(
      envelope({
        tenant_id: 1,
        document_type: 'credit_note',
        document_id: 17,
        document_number: 'CN-TEST-3',
        series: 'credit_note',
        period: '202611',
        audited_at: '2026-11-19T12:00:00Z',
        exceptions: [stray],
      }),
    );
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('[data-testid="sequence-source-details"]')?.textContent,
    ).toContain('CN-TEST-3');

    fixture.componentInstance.changePage({ page: 2, per_page: 10 });
    fixture.detectChanges();
    expect(fixture.componentInstance.selectedDocument()).toBeNull();
    http
      .expectOne(
        (req) =>
          req.url === apiUrl('/invoice-sequences/exceptions') && req.params.get('page') === '2',
      )
      .flush(envelope(audit([], { current_page: 2 })));
  });

  it('discards the previous scope when loading the next scope', () => {
    const session = signInWith(['invoice-sequences.show']);
    render();
    const old = http.expectOne((req) => req.url === apiUrl('/invoice-sequences/exceptions'));

    session.setTenantAdmin({
      ...tenantAdminWithPermissions(['invoice-sequences.show']),
      tenant_id: 2,
    });
    fixture.detectChanges();

    expect(old.cancelled).toBe(true);
    const next = http.expectOne((req) => req.url === apiUrl('/invoice-sequences/exceptions'));
    expect(next.request.params.get('tenant_id')).toBe(null);
    next.flush(envelope(audit([finding()])));
    fixture.detectChanges();
    expect(fixture.componentInstance.result()).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('CN-TEST-3');
  });

  it('shows pending audit state and stays guarded by the report permission', () => {
    signInWith(['invoices.show']);
    render();
    http.expectNone((req) => req.url === apiUrl('/invoice-sequences/exceptions'));
    signInWith(['invoice-sequences.show']);
    fixture.detectChanges();

    http
      .expectOne((req) => req.url === apiUrl('/invoice-sequences/exceptions'))
      .flush(envelope({ ...audit([]), audit_pending: true, audited_at: null }));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('invoices.sequences.pending.title');
  });
});

function envelope<T>(data: T) {
  return { data, success: true, statusCode: 200, message: '' };
}

function audit(data: InvoiceSequenceException[], paging: { current_page?: number } = {}) {
  return {
    findings: {
      data,
      pagination: { total: 11, per_page: 10, current_page: paging.current_page ?? 1, last_page: 2 },
    },
    audit_pending: false,
    audited_at: '2026-11-19T13:45:00+01:00',
  };
}

function finding(): InvoiceSequenceException {
  return {
    id: 5,
    tenant_id: 1,
    series: 'credit_note',
    period: '202611',
    kind: 'out_of_range',
    ordinal_from: 3,
    ordinal_to: 3,
    document_type: 'credit_note',
    document_id: 17,
    document_number: 'CN-TEST-3',
    audited_at: '2026-11-19T12:00:00Z',
  };
}
