import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CmsLivePreviewComponent } from './cms-live-preview.component';

describe('CMS live preview', () => {
  const storeOrigin = 'https://storefront.example.test';
  const tenantKey = 'resolved-tenant-preview-key';
  let fixture: ComponentFixture<CmsLivePreviewComponent>;
  let request: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', class {
      observe() {}
      disconnect() {}
    });
    request = vi.fn(() => of({ preview_url: storeOrigin, preview_tenant_key: tenantKey }));
    TestBed.configureTestingModule({
      imports: [CmsLivePreviewComponent],
      providers: [provideTranslateService(), { provide: ApiClient, useValue: { get: request } }],
    });
    fixture = TestBed.createComponent(CmsLivePreviewComponent);
    fixture.componentRef.setInput('kind', 'pages');
    fixture.componentRef.setInput('draft', { en: { title: 'Draft page' }, ar: { title: 'مسودة الصفحة' } });
  });

  afterEach(() => {
    fixture.destroy();
    vi.unstubAllGlobals();
  });

  it('sends draft and locale updates exclusively to the verified storefront frame', async () => {
    fixture.componentRef.setInput('recordId', 18);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(request).toHaveBeenCalledWith('cms/editor-preview', { params: { kind: 'pages', id: 18 } });
    const iframe = fixture.nativeElement.querySelector('iframe') as HTMLIFrameElement;
    expect(iframe.getAttribute('sandbox')).toBe('allow-scripts allow-same-origin');
    const url = new URL(iframe.src);
    const nonce = url.searchParams.get('previewNonce');
    expect(url.origin).toBe(storeOrigin);
    expect(url.pathname).toBe('/preview/cms-editor');
    const frameWindow = iframe.contentWindow!;
    const send = vi.spyOn(frameWindow, 'postMessage').mockImplementation(() => undefined);
    const ready = { type: 'cartjoin:cms-editor:ready', nonce, tenantKey };
    window.dispatchEvent(new MessageEvent('message', { source: frameWindow, origin: storeOrigin, data: { ...ready, tenantKey: 'other-tenant' } }));
    expect(fixture.componentInstance.status()).toBe('connecting');
    expect(send).not.toHaveBeenCalled();

    window.dispatchEvent(new MessageEvent('message', { source: frameWindow, origin: storeOrigin, data: ready }));
    fixture.detectChanges();
    await vi.waitFor(() => expect(send).toHaveBeenCalledWith(expect.objectContaining({
      type: 'cartjoin:cms-editor:update',
      payload: expect.objectContaining({ kind: 'pages', locale: 'en', title: 'Draft page' }),
    }), storeOrigin));

    fixture.componentInstance.locale.set('ar');
    fixture.detectChanges();
    await vi.waitFor(() => expect(send).toHaveBeenLastCalledWith(expect.objectContaining({
      payload: expect.objectContaining({ locale: 'ar', title: 'مسودة الصفحة' }),
    }), storeOrigin));
  });

  it('shows an unavailable state when no storefront origin is configured', async () => {
    request.mockReturnValue(of({ preview_url: null, preview_tenant_key: tenantKey }));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.componentInstance.status()).toBe('unavailable');
    expect(fixture.nativeElement.querySelector('iframe')).toBeNull();
  });
});
