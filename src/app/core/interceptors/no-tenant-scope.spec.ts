/**
 * The tenant-scope contract, enforced across the whole source tree.
 *
 * The acting tenant is a JWT claim. A request that also names a tenant is
 * either redundant or a mismatch the backend refuses, and a create payload
 * carrying `tenant_id` is rejected outright — `BelongsToCurrentTenant` fills it
 * from the resolved context and nothing else may set it.
 *
 * The platform-admin dashboard is the mirror image: there `tenant_id` is a
 * legitimate create field and `?tenantId=` a legitimate filter. Feature code
 * ported from that application is therefore the likely source of a violation,
 * which is exactly why this scans sources rather than trusting review.
 */
const sources = import.meta.glob(['/src/**/*.ts', '/src/**/*.html'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

/** Drops comments so prose about the rule is not mistaken for a breach of it. */
function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

function scan(predicate: (path: string) => boolean, pattern: RegExp): string[] {
  return Object.entries(sources)
    .filter(([path]) => !path.endsWith('.spec.ts') && predicate(path))
    .filter(([, source]) => pattern.test(stripComments(source)))
    .map(([path]) => path)
    .sort();
}

describe('tenant scope contract', () => {
  /**
   * Exactly one file may name the header: the interceptor that stamps it on the
   * five pre-token auth requests, where no JWT claim exists yet to resolve the
   * store from. Anywhere else it is a leak.
   */
  it('names the header only in the interceptor that owns the pre-token case', () => {
    expect(scan(() => true, /X-Tenant-(?:ID|Code)/i)).toEqual([
      '/src/app/core/interceptors/tenant-identity.interceptor.ts',
    ]);
  });

  it('builds no list query carrying a tenant filter', () => {
    // Query utilities are the single place a list's request parameters are
    // assembled, so a tenant filter cannot reach the wire without passing here.
    const offenders = scan(
      (path) => path.endsWith('-query.util.ts'),
      /\btenantId\b|['"]tenant_id['"]/,
    );

    expect(offenders).toEqual([]);
  });

  it('builds no write payload carrying a tenant id', () => {
    const offenders = scan(
      (path) => /-payload(s)?\.ts$/.test(path) || path.endsWith('-form-payload.ts'),
      /\btenant_id\b|\btenantId\b/,
    );

    expect(offenders).toEqual([]);
  });

  it('declares no tenant filter in a feature filter model', () => {
    const offenders = scan(
      (path) => path.endsWith('-filters.model.ts'),
      /\btenantId\b|\btenant_id\b/,
    );

    expect(offenders).toEqual([]);
  });

  it('scans a real source tree rather than silently matching nothing', () => {
    const scanned = Object.keys(sources).filter((path) => !path.endsWith('.spec.ts'));

    expect(scanned.length).toBeGreaterThan(100);
  });
});
