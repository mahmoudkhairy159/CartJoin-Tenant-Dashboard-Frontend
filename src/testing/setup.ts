import { beforeEach, expect } from 'vitest';

/**
 * Global test setup.
 *
 * Pins the suite to UTC. `datetime-local` round-trips (flash sales, banners,
 * coupons) convert between local wall-clock and the ISO-8601 UTC the backend
 * stores, so any assertion on the wire value is offset-dependent. Without this
 * the same spec passes in CI (UTC) and fails on a developer machine in, say,
 * GMT+3 — a false failure that says nothing about the code.
 */
process.env['TZ'] = 'UTC';

/**
 * Blocks real network access.
 *
 * `ApiClient` injects `HttpClient`, which Angular root-provides over a fetch
 * backend. A spec that renders a component reaching for reference data (the
 * country/state/city cascade, currency and tenant dropdowns) without stubbing
 * the feature API service therefore issues a **live request to the configured
 * backend** — in development, a production host. Those requests time out on a
 * slow or offline machine and fail specs that have nothing to do with the
 * change under test, so the suite stops being trustworthy.
 *
 * Rejecting here keeps that impossible. The message names the offending test,
 * because Vitest attributes an unhandled rejection to whichever worker was
 * active rather than to the test that made the call.
 *
 * Specs that exercise the HTTP layer itself use `provideHttpClientTesting`,
 * which never reaches the backend and so never reaches this guard.
 */
let currentTest = '<unknown test>';

beforeEach(() => {
  const state = expect.getState();
  currentTest = `${state.testPath ?? '<unknown file>'} > ${state.currentTestName ?? '<unknown test>'}`;
});

globalThis.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const url =
    typeof input === 'string' ? input : input instanceof URL ? input.href : (input as Request).url;
  const method = init?.method ?? (input as Request)?.method ?? 'GET';

  return Promise.reject(
    new Error(
      `Blocked a real network request from a unit test.\n` +
        `  ${method} ${url}\n` +
        `  in: ${currentTest}\n` +
        `Provide a stub for the feature API service this component injects ` +
        `(for the geo cascade: CountriesApiService, StatesApiService, CitiesApiService), ` +
        `or use provideHttpClientTesting when asserting on the request itself.`,
    ),
  );
};
