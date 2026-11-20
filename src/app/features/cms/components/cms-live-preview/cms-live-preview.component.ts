import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { ApiClient } from '@core/api/api-client.service';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { CmsPreviewContext, CmsPreviewDraft, CmsPreviewKind, CmsPreviewLocale } from './cms-live-preview.model';

const DEVICES = { desktop: 1200, tablet: 768, mobile: 390 } as const;
type Device = keyof typeof DEVICES;
type PreviewStatus = 'loading' | 'connecting' | 'ready' | 'unavailable';

interface PreviewFrame {
  url: SafeResourceUrl;
  origin: string;
  tenantKey: string;
  nonce: string;
}

@Component({
  selector: 'app-cms-live-preview',
  imports: [LoadingBlockComponent, TranslatePipe],
  templateUrl: './cms-live-preview.component.html',
  styleUrl: './cms-live-preview.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CmsLivePreviewComponent {
  private readonly api = inject(ApiClient);
  private readonly document = inject(DOCUMENT);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly i18n = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly browser = this.document.defaultView;
  private readonly viewport = viewChild<ElementRef<HTMLElement>>('viewport');
  private readonly iframe = viewChild<ElementRef<HTMLIFrameElement>>('iframe');
  private readonly canvasWidth = signal(0);
  private readonly context = signal<CmsPreviewContext | null>(null);
  private readonly reload = signal(0);
  private readonly epoch = signal(0);
  private readonly frameLocale = this.i18n.getCurrentLang() === 'ar' ? 'ar' : 'en';
  readonly kind = input.required<CmsPreviewKind>();
  readonly recordId = input<number | null>(null);
  readonly draft = input.required<CmsPreviewDraft>();
  readonly device = signal<Device>('desktop');
  readonly locale = signal<CmsPreviewLocale>(this.frameLocale);
  readonly status = signal<PreviewStatus>('loading');
  readonly frame = signal<PreviewFrame | null>(null);
  readonly deviceOptions: readonly Device[] = ['desktop', 'tablet', 'mobile'];
  readonly localeOptions = ['ar', 'en'] as const;
  readonly frameWidth = computed(() => DEVICES[this.device()]);
  readonly frameHeight = 820;
  readonly scale = computed(() => Math.min(1, this.canvasWidth() / this.frameWidth()) || 1);

  constructor() {
    const browser = this.browser;
    if (!browser) return;

    browser.addEventListener('message', this.receive);
    this.destroyRef.onDestroy(() => browser.removeEventListener('message', this.receive));

    effect((cleanup) => {
      const id = this.recordId();
      const kind = this.kind();
      this.reload();
      this.context.set(null);
      this.status.set('loading');
      const request = this.api.get<CmsPreviewContext>('cms/editor-preview', {
        params: { kind, ...(id === null ? {} : { id }) },
      }).subscribe({
        next: (value) => {
          if (value?.preview_url && value.preview_tenant_key) this.context.set(value);
          else this.status.set('unavailable');
        },
        error: () => this.status.set('unavailable'),
      });
      cleanup(() => request.unsubscribe());
    });

    effect((cleanup) => {
      const container = this.viewport()?.nativeElement;
      if (!container) return;
      this.canvasWidth.set(container.clientWidth);
      const observer = new ResizeObserver(() => this.canvasWidth.set(container.clientWidth));
      observer.observe(container);
      cleanup(() => observer.disconnect());
    });

    effect((cleanup) => {
      const context = this.context();
      this.epoch();
      if (!context?.preview_url) {
        this.frame.set(null);
        return;
      }
      const frame = this.createFrame(context);
      this.frame.set(frame);
      this.status.set(frame ? 'connecting' : 'unavailable');
      if (frame) {
        const timeout = browser.setTimeout(() => {
          if (this.status() === 'connecting') this.status.set('unavailable');
        }, 15000);
        cleanup(() => browser.clearTimeout(timeout));
      }
    });

    effect((cleanup) => {
      const frame = this.frame();
      const iframeWindow = this.iframe()?.nativeElement.contentWindow;
      const locale = this.locale();
      const payload = { ...this.draft()[locale], kind: this.kind(), locale };
      if (!frame || !iframeWindow || this.status() !== 'ready') return;
      const timeout = browser.setTimeout(() => {
        iframeWindow.postMessage({
          type: 'cartjoin:cms-editor:update',
          nonce: frame.nonce,
          tenantKey: frame.tenantKey,
          payload,
        }, frame.origin);
      }, 80);
      cleanup(() => browser.clearTimeout(timeout));
    });
  }

  retry(): void {
    if (this.context()) this.epoch.update((version) => version + 1);
    else this.reload.update((version) => version + 1);
  }

  private readonly receive = (event: MessageEvent<unknown>): void => {
    const frame = this.frame();
    if (!frame || event.source !== this.iframe()?.nativeElement.contentWindow || event.origin !== frame.origin) return;
    const message = event.data as { type?: string; nonce?: string; tenantKey?: string } | null;
    if (message?.type === 'cartjoin:cms-editor:ready' && message.nonce === frame.nonce && message.tenantKey === frame.tenantKey) {
      this.status.set('ready');
    }
  };

  private createFrame(context: CmsPreviewContext): PreviewFrame | null {
    const browser = this.browser;
    if (!browser || !context.preview_url) return null;
    try {
      const target = new URL(context.preview_url);
      const isLocal = (hostname: string) => hostname === '127.0.0.1' || hostname === 'localhost' || hostname.endsWith('.localhost');
      const localPair = isLocal(target.hostname) && isLocal(browser.location.hostname);
      if (
        (target.protocol !== 'https:' && !(target.protocol === 'http:' && localPair)) ||
        target.origin === browser.location.origin || target.pathname !== '/' ||
        target.search || target.hash || target.username || target.password
      ) return null;
      const nonce = browser.crypto.randomUUID();
      target.pathname = '/preview/cms-editor';
      target.searchParams.set('previewOrigin', browser.location.origin);
      target.searchParams.set('previewNonce', nonce);
      target.searchParams.set('lang', this.frameLocale);
      return {
        url: this.sanitizer.bypassSecurityTrustResourceUrl(target.href),
        origin: target.origin,
        tenantKey: context.preview_tenant_key,
        nonce,
      };
    } catch {
      return null;
    }
  }
}
