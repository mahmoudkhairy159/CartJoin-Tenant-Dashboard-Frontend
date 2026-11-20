import { webcrypto } from 'node:crypto';
import { afterEach, beforeEach, vi } from 'vitest';

/** Supplies the browser primitives used by durable finance submissions. */
export function stubFinanceWriteBrowser(): void {
  let originalLocks: PropertyDescriptor | undefined;

  beforeEach(() => {
    vi.stubGlobal('crypto', webcrypto);
    originalLocks = Object.getOwnPropertyDescriptor(navigator, 'locks');
    Object.defineProperty(navigator, 'locks', {
      configurable: true,
      value: { request: async (_name: string, work: () => unknown) => work() },
    });
  });

  afterEach(() => {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith('ui.finance-write.')) localStorage.removeItem(key);
    }
    if (originalLocks) {
      Object.defineProperty(navigator, 'locks', originalLocks);
    } else {
      Reflect.deleteProperty(navigator, 'locks');
    }
    vi.unstubAllGlobals();
  });
}
