import { DOCUMENT } from '@angular/common';
import { DestroyRef, inject, signal } from '@angular/core';
import { Observable, Subscription, take } from 'rxjs';

interface PreviewTarget {
  url: string | null;
  tenantKey: string;
  path: string;
  area?: 'home';
  locale?: 'en' | 'ar';
  mobile?: boolean;
}

export function createStorefrontPreview() {
  const browser = inject(DOCUMENT).defaultView;
  const pending = signal(false);
  const status = signal('');
  let cleanup: ((close: boolean) => void) | undefined;
  inject(DestroyRef).onDestroy(() => cleanup?.(true));

  return {
    pending: pending.asReadonly(),
    status: status.asReadonly(),
    open(target: PreviewTarget, content: Observable<object | undefined>): void {
      cleanup?.(true);
      status.set('');
      const url = browser ? previewUrl(target.url, browser.location.hostname) : null;
      if (!browser || !url || !target.tenantKey) {
        status.set('storefront.design.previewUnavailable');
        return;
      }

      const nonce = browser.crypto.randomUUID();
      url.pathname = target.path;
      url.searchParams.set('designPreview', nonce);
      url.searchParams.set('previewOrigin', browser.location.origin);
      if (target.area) url.searchParams.set('previewArea', target.area);
      if (target.locale) url.searchParams.set('previewLocale', target.locale);
      const popup = browser.open(url.href, '_blank', target.mobile ? 'popup,width=390,height=844' : '');
      if (!popup) {
        status.set('storefront.design.previewBlocked');
        return;
      }

      let ready = false;
      let sent = false;
      let payload: object | undefined;
      let request: Subscription | undefined;
      const send = () => {
        if (!ready || sent || !payload) return;
        sent = true;
        popup.postMessage({
          ...payload,
          type: 'cartjoin:design-preview:apply',
          nonce,
          tenantKey: target.tenantKey,
        }, url.origin);
      };
      const onMessage = (event: MessageEvent<unknown>) => {
        if (event.source !== popup || event.origin !== url.origin || !event.data || typeof event.data !== 'object') return;
        const data = event.data as { type?: string; nonce?: string; tenantKey?: string };
        if (data.nonce !== nonce || data.tenantKey !== target.tenantKey) return;
        if (data.type === 'cartjoin:design-preview:ready') {
          ready = true;
          send();
        } else if (data.type === 'cartjoin:design-preview:applied' && sent) {
          cleanup?.(false);
          status.set('storefront.design.previewOpened');
        }
      };
      const failed = (message: string) => {
        cleanup?.(true);
        status.set(message);
      };

      pending.set(true);
      browser.addEventListener('message', onMessage);
      const timeout = browser.setTimeout(() => failed('storefront.design.previewTimeout'), 12_000);
      cleanup = (close) => {
        browser.removeEventListener('message', onMessage);
        browser.clearTimeout(timeout);
        request?.unsubscribe();
        if (close) popup.close();
        cleanup = undefined;
        pending.set(false);
      };
      request = content.pipe(take(1)).subscribe({
        next: (value) => {
          if (!value) {
            failed('storefront.design.previewUnavailable');
            return;
          }
          payload = value;
          send();
        },
        error: () => failed('storefront.design.previewUnavailable'),
      });
    },
  };
}

function previewUrl(value: string | null, dashboardHost: string): URL | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    const local = url.protocol === 'http:' && localHost(dashboardHost) && localHost(url.hostname);
    return (local || url.protocol === 'https:') && !url.username && !url.password &&
      url.pathname === '/' && !url.search && !url.hash ? url : null;
  } catch {
    return null;
  }
}

function localHost(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname.endsWith('.localhost');
}
