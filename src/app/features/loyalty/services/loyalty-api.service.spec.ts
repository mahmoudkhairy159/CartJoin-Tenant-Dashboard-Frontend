import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { LoyaltyAccountStatus } from '@domain/enums/loyalty-account-status';
import { LoyaltyAdjustmentStatus } from '@domain/enums/loyalty-adjustment-status';
import { LoyaltyOutstandingPointsDisposition } from '@domain/enums/loyalty-outstanding-points-disposition';
import { LoyaltyProgramVersionStatus } from '@domain/enums/loyalty-program-version-status';
import {
  LOYALTY_EXPORT_REPORT_TYPES,
  canActivateVersion,
  canDecideAdjustment,
  canResumeAccount,
  canSuspendAccount,
  exportStatusValue,
  isMissingAccount,
  isOwnAdjustment,
  isTerminalExportStatus,
  windDownNeedsDeadline,
  windDownNeedsReplacement,
} from '@domain/models/loyalty.model';
import { LoyaltyApiService } from './loyalty-api.service';
import { apiUrl } from '../../../../testing/api-url';

const UUID = '9c8b7a6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d';

describe('LoyaltyApiService', () => {
  let service: LoyaltyApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(LoyaltyApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  /**
   * The reason this spec exists first. Every loyalty list omits `per_page`
   * from its pagination block, so `ApiClient` falls back to the row count —
   * short on the last page, and the pager's size selector would jump.
   */
  it('restores the requested page size every list omits', () => {
    let result: { pagination: { per_page: number } } | undefined;
    service.listAccounts({ per_page: 50 }).subscribe((value) => (result = value));

    expectOne('/loyalty/accounts', 'GET').flush({
      success: true,
      statusCode: 200,
      data: {
        items: [{ public_id: UUID }],
        pagination: { current_page: 1, last_page: 1, total: 1 },
      },
    });

    expect(result?.pagination.per_page).toBe(50);
  });

  /** camelCase on the wire, like every other filter on this surface. */
  it('sends the two account filters the query actually reads', () => {
    service.listAccounts({ status: LoyaltyAccountStatus.SUSPENDED, tier_id: 4 }).subscribe();

    const request = expectOne('/loyalty/accounts', 'GET');
    expect(request.request.params.get('status')).toBe(String(LoyaltyAccountStatus.SUSPENDED));
    expect(request.request.params.get('tierId')).toBe('4');
    expect(request.request.params.has('tenantId')).toBe(false);
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(page());
  });

  /** Tiers and versions accept a filter array the service never reads. */
  it('sends no filters to the lists that ignore them', () => {
    service.listTiers({ page: 2 }).subscribe();
    const tiers = expectOne('/loyalty/tiers', 'GET');
    expect(tiers.request.params.get('page')).toBe('2');
    expect(tiers.request.params.keys().sort()).toEqual(['page', 'per_page']);
    tiers.flush(page());

    service.listVersions().subscribe();
    const versions = expectOne('/loyalty/program/versions', 'GET');
    expect(versions.request.params.keys().sort()).toEqual(['per_page']);
    versions.flush(page());
  });

  /** Four lifecycle routes, one permission key, one of them with a body. */
  it('drives the program lifecycle on its four routes', () => {
    service.pauseProgram().subscribe();
    expectOne('/loyalty/program/pause', 'POST');

    service.resumeProgram().subscribe();
    expectOne('/loyalty/program/resume', 'POST');

    service.deactivateProgram().subscribe();
    expectOne('/loyalty/program/deactivate', 'POST');

    service
      .windDownProgram({
        outstanding_points_disposition:
          LoyaltyOutstandingPointsDisposition.EXPIRE_AT_PUBLISHED_DEADLINE,
        wind_down_ends_at: '2027-01-01T00:00:00.000Z',
      })
      .subscribe();
    const windDown = expectOne('/loyalty/program/wind-down', 'POST');
    expect((windDown.request.body as Record<string, unknown>)['wind_down_ends_at']).toBe(
      '2027-01-01T00:00:00.000Z',
    );
  });

  it('activates a version on its own route, by uuid', () => {
    service.activateVersion(UUID).subscribe();
    expectOne(`/loyalty/program/versions/${UUID}/activate`, 'POST');
  });

  /** A tier is deactivated, never deleted — there is no DELETE route. */
  it('deactivates a tier rather than deleting it', () => {
    service.deactivateTier(UUID).subscribe();
    expectOne(`/loyalty/tiers/${UUID}/deactivate`, 'POST');
  });

  /** Points move, so a replayed submission must be recognisable. */
  it('generates an idempotency key for an adjustment when none is supplied', () => {
    service
      .submitAdjustment(UUID, { points: -50, reason_code: 1, explanation: 'Correction' })
      .subscribe();

    const body = expectOne(`/loyalty/accounts/${UUID}/adjustments`, 'POST').request.body as Record<
      string,
      unknown
    >;
    expect(typeof body['idempotency_key']).toBe('string');
    // Signed: a negative takes points away.
    expect(body['points']).toBe(-50);
  });

  it('keeps an idempotency key the caller did supply', () => {
    service
      .submitAdjustment(UUID, {
        points: 10,
        reason_code: 1,
        explanation: 'Goodwill',
        idempotency_key: 'mine',
      })
      .subscribe();

    const body = expectOne(`/loyalty/accounts/${UUID}/adjustments`, 'POST').request.body as Record<
      string,
      unknown
    >;
    expect(body['idempotency_key']).toBe('mine');
  });

  /** A decision carries a note and a step-up password. */
  it('sends the decision note and step-up value on approve and reject', () => {
    service.approveAdjustment(UUID, { decision_note: 'Verified', password: 'secret' }).subscribe();
    const approve = expectOne(`/loyalty/adjustments/${UUID}/approve`, 'POST');
    expect(approve.request.body).toEqual({ decision_note: 'Verified', password: 'secret' });

    service.rejectAdjustment(UUID, { decision_note: 'No', password: 'secret' }).subscribe();
    expectOne(`/loyalty/adjustments/${UUID}/reject`, 'POST');
  });

  it('reads the four reports from their own routes', () => {
    service.liability().subscribe();
    expectOne('/loyalty/liability', 'GET').flush(envelope({ outstanding_points: 0 }));

    service.aging().subscribe();
    expectOne('/loyalty/reports/aging', 'GET').flush(envelope({ buckets: [] }));

    service.engagement().subscribe();
    expectOne('/loyalty/reports/engagement', 'GET').flush(envelope({ active_accounts: 0 }));

    service.runReconciliation().subscribe();
    expectOne('/loyalty/reconciliation', 'POST').flush(envelope({ tenant_id: 1, mismatches: null, status: 1 }));
  });

  it('queues an export and polls it by uuid', () => {
    service.startExport({ report_type: LOYALTY_EXPORT_REPORT_TYPES.ACCOUNTS }).subscribe();
    const start = expectOne('/loyalty/exports', 'POST');
    expect((start.request.body as Record<string, unknown>)['report_type']).toBe(2);

    service.showExport(UUID).subscribe();
    expectOne(`/loyalty/exports/${UUID}`, 'GET');

    service.downloadExport(UUID).subscribe();
    const download = expectOne(`/loyalty/exports/${UUID}/download`, 'GET');
    expect(download.request.responseType).toBe('blob');
  });

  describe('accounts list export adapter', () => {
    it('queues report_type 2 with the list filters and maps public_id to job_id', () => {
      let dispatched: unknown;
      service
        .startAccountsExport({ status: LoyaltyAccountStatus.ACTIVE, tier_id: 3, page: 4 })
        .subscribe((d) => (dispatched = d));

      const start = expectOne('/loyalty/exports', 'POST');
      expect(start.request.body).toEqual({
        report_type: 2,
        filters: { status: LoyaltyAccountStatus.ACTIVE, tier_id: 3 },
      });
      start.flush(envelope({ public_id: UUID, status: 'queued' }));

      expect(dispatched).toEqual({ job_id: UUID, status: 'QUEUED', estimated_count: 0 });
    });

    it('sends no filters key when the list is unfiltered', () => {
      service.startAccountsExport({}).subscribe();
      const start = expectOne('/loyalty/exports', 'POST');
      expect(start.request.body).toEqual({ report_type: 2 });
      start.flush(envelope({ public_id: UUID, status: 'queued' }));
    });

    it('maps the show route onto the shared status shape', () => {
      let status: unknown;
      service.exportStatus(UUID).subscribe((s) => (status = s));
      expectOne(`/loyalty/exports/${UUID}`, 'GET').flush(
        envelope({
          public_id: UUID,
          status: 'completed',
          download_available: true,
          row_count: 12,
          expires_at: '2026-09-21T00:00:00+00:00',
        }),
      );

      expect(status).toEqual({
        job_id: UUID,
        status: 'COMPLETED',
        requested_at: '',
        completed_at: null,
        expires_at: '2026-09-21T00:00:00+00:00',
        row_count: 12,
      });
    });

    it('reports a completed export that can no longer be downloaded as EXPIRED', () => {
      let status: { status?: string } | undefined;
      service.exportStatus(UUID).subscribe((s) => (status = s));
      expectOne(`/loyalty/exports/${UUID}`, 'GET').flush(
        envelope({ public_id: UUID, status: 'completed', download_available: false }),
      );

      expect(status?.status).toBe('EXPIRED');
    });

    it('resolves the module’s {} not-found answer to undefined', () => {
      let status: unknown = 'unset';
      service.exportStatus(UUID).subscribe((s) => (status = s));
      expectOne(`/loyalty/exports/${UUID}`, 'GET').flush(envelope({}));

      expect(status).toBeUndefined();
    });
  });

  function expectOne(path: string, method: string) {
    return http.expectOne((r) => r.url === apiUrl(path) && r.method === method);
  }
});

/** The rules the services enforce, mirrored as hints for the UI. */
describe('loyalty domain rules', () => {
  it('treats an empty account payload as not found, because the API does not 404', () => {
    expect(isMissingAccount(undefined)).toBe(true);
    expect(isMissingAccount({})).toBe(true);
    expect(isMissingAccount({ public_id: UUID })).toBe(false);
  });

  it('suspends only an active account and resumes only a suspended one', () => {
    expect(canSuspendAccount(LoyaltyAccountStatus.ACTIVE)).toBe(true);
    expect(canSuspendAccount(LoyaltyAccountStatus.SUSPENDED)).toBe(false);
    expect(canResumeAccount(LoyaltyAccountStatus.SUSPENDED)).toBe(true);
    expect(canResumeAccount(LoyaltyAccountStatus.ACTIVE)).toBe(false);
    expect(canResumeAccount(null)).toBe(false);
  });

  it('activates only a draft version', () => {
    expect(canActivateVersion(LoyaltyProgramVersionStatus.DRAFT)).toBe(true);
    expect(canActivateVersion(LoyaltyProgramVersionStatus.ACTIVE)).toBe(false);
    expect(canActivateVersion(null)).toBe(false);
  });

  it('decides only a pending adjustment', () => {
    expect(canDecideAdjustment(LoyaltyAdjustmentStatus.PENDING)).toBe(true);
    expect(canDecideAdjustment(LoyaltyAdjustmentStatus.POSTED)).toBe(false);
  });

  /** The service refuses self-approval outright, whatever the role holds. */
  it('recognises the signed-in admin as the maker', () => {
    expect(isOwnAdjustment({ maker_id: 7, maker_type: 'tenant_admin' }, 7)).toBe(true);
    expect(isOwnAdjustment({ maker_id: 7, maker_type: 'tenant_admin' }, 9)).toBe(false);
    // A different actor type with the same numeric id is a different person.
    expect(isOwnAdjustment({ maker_id: 7, maker_type: 'admin' }, 7)).toBe(false);
    expect(isOwnAdjustment({ maker_id: 7, maker_type: 'tenant_admin' }, null)).toBe(false);
  });

  it('asks for a deadline or a replacement depending on the disposition', () => {
    const {
      REDEEM_DURING_WIND_DOWN,
      EXPIRE_AT_PUBLISHED_DEADLINE,
      MIGRATE_TO_REPLACEMENT_PROGRAM,
    } = LoyaltyOutstandingPointsDisposition;

    expect(windDownNeedsDeadline(REDEEM_DURING_WIND_DOWN)).toBe(true);
    expect(windDownNeedsDeadline(EXPIRE_AT_PUBLISHED_DEADLINE)).toBe(true);
    expect(windDownNeedsDeadline(MIGRATE_TO_REPLACEMENT_PROGRAM)).toBe(false);

    expect(windDownNeedsReplacement(MIGRATE_TO_REPLACEMENT_PROGRAM)).toBe(true);
    expect(windDownNeedsReplacement(REDEEM_DURING_WIND_DOWN)).toBe(false);
    expect(windDownNeedsReplacement(null)).toBe(false);
  });

  it('stops polling once an export can no longer change', () => {
    expect(isTerminalExportStatus('completed')).toBe(true);
    expect(isTerminalExportStatus('failed')).toBe(true);
    expect(isTerminalExportStatus('expired')).toBe(true);
    expect(isTerminalExportStatus('queued')).toBe(false);
    expect(isTerminalExportStatus('processing')).toBe(false);
    expect(isTerminalExportStatus(undefined)).toBe(false);
  });

  it('maps an export key string back to its generated enum', () => {
    expect(exportStatusValue('processing')).toBe(2);
    expect(exportStatusValue('completed')).toBe(3);
    expect(exportStatusValue('nonsense')).toBeNull();
    expect(exportStatusValue(undefined)).toBeNull();
  });
});

function envelope<T>(data: T) {
  return { success: true, statusCode: 200, data };
}

function page() {
  return envelope({
    items: [],
    pagination: { current_page: 1, last_page: 1, total: 0 },
  });
}
