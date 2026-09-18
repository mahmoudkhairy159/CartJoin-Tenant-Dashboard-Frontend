import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ContentBlockType } from '@domain/enums/content-block-type';
import { provideTranslateStub } from '../../../../testing/translate.stub';
import { ContentViewerComponent } from './content-viewer.component';

/**
 * The hostile-input fixture. Two independent attack shapes in one string: a
 * `<script>` element and an inline `onerror` handler on an image that always
 * fails to load. If either ever becomes live DOM, this component has failed at
 * the one job it exists for.
 */
const HOSTILE = '<script>alert(1)</script><img src=x onerror="alert(2)">';

describe('ContentViewerComponent', () => {
  let fixture: ComponentFixture<ContentViewerComponent>;

  function create(inputs: {
    content?: string | null;
    type?: ContentBlockType | null;
    locale?: string;
  }): ComponentFixture<ContentViewerComponent> {
    const created = TestBed.createComponent(ContentViewerComponent);
    created.componentRef.setInput('content', inputs.content ?? null);
    if (inputs.type !== undefined) {
      created.componentRef.setInput('type', inputs.type);
    }
    created.componentRef.setInput('locale', inputs.locale ?? 'en');
    created.detectChanges();
    return created;
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ContentViewerComponent],
      providers: [provideTranslateStub()],
    }).compileComponents();
  });

  describe('hostile tenant content', () => {
    beforeEach(() => {
      fixture = create({ content: HOSTILE });
    });

    it('defaults to the rendered preview, with raw source one click away', () => {
      expect(fixture.componentInstance.activeMode()).toBe('rendered');
      const frame = (fixture.nativeElement as HTMLElement).querySelector(
        '[data-testid="content-viewer-frame"]',
      );
      expect(frame).not.toBeNull();
    });

    it('escapes the payload instead of interpreting it', () => {
      fixture.componentInstance.setMode('source');
      fixture.detectChanges();
      const host = fixture.nativeElement as HTMLElement;
      expect(host.querySelector('script')).toBeNull();
      expect(host.querySelector('img')).toBeNull();
      // The text is present; the DOM is not.
      const source = host.querySelector('[data-testid="content-viewer-source-body"]');
      expect(source?.textContent).toBe(HOSTILE);
    });

    it('never sets innerHTML anywhere in its template', () => {
      // A regression guard on the mitigation §4.3 names explicitly: "no
      // innerHTML of server content". Reading the compiled template source is
      // the only way to assert the *absence* of a binding.
      const template = ContentViewerComponent.toString();
      expect(template).not.toContain('innerHTML');
    });

    it('renders the preview in an iframe that is sandboxed and script-free', () => {
      fixture.componentInstance.setMode('rendered');
      fixture.detectChanges();

      const frame = (fixture.nativeElement as HTMLElement).querySelector(
        '[data-testid="content-viewer-frame"]',
      ) as HTMLIFrameElement | null;

      expect(frame).not.toBeNull();
      // Present and empty: opaque origin, no scripts, no forms, no navigation.
      expect(frame?.hasAttribute('sandbox')).toBe(true);
      expect(frame?.getAttribute('sandbox')).toBe('');
      expect(frame?.getAttribute('sandbox')).not.toContain('allow-scripts');

      // Angular sanitizes `srcdoc` as SecurityContext.HTML before the frame
      // ever sees it — the second, independent barrier.
      const srcdoc = frame?.getAttribute('srcdoc') ?? '';
      expect(srcdoc).not.toContain('<script');
      expect(srcdoc).not.toContain('onerror');
    });
  });

  it('offers no preview toggle for text or markdown, and stays on source', () => {
    const text = create({ content: 'plain', type: ContentBlockType.TEXT });
    expect(text.componentInstance.canPreview()).toBe(false);
    expect(
      (text.nativeElement as HTMLElement).querySelector('[data-testid="content-viewer-rendered"]'),
    ).toBeNull();

    // Even if the mode was set while the type was HTML, the active mode falls
    // back — a text body must never be handed to the frame.
    text.componentInstance.setMode('rendered');
    text.detectChanges();
    expect(text.componentInstance.activeMode()).toBe('source');
    expect(
      (text.nativeElement as HTMLElement).querySelector('[data-testid="content-viewer-frame"]'),
    ).toBeNull();
  });

  it('shows markdown unrendered and says so, because no markdown parser is installed', () => {
    const markdown = create({ content: '# Heading', type: ContentBlockType.MARKDOWN });
    const host = markdown.nativeElement as HTMLElement;
    expect(host.querySelector('h1')).toBeNull();
    expect(host.textContent).toContain('contentViewer.notes.markdown');
    expect(host.querySelector('[data-testid="content-viewer-source-body"]')?.textContent).toBe(
      '# Heading',
    );
  });

  describe('direction', () => {
    it('follows the displayed translation locale, not the UI language', () => {
      const arabic = create({ content: 'مرحبا', locale: 'ar' });
      expect(arabic.componentInstance.dir()).toBe('rtl');
      // dir() feeds both the preview frame and the source <pre>; flip to
      // source to assert the visible element's direction attribute.
      arabic.componentInstance.setMode('source');
      arabic.detectChanges();
      expect(
        arabic.nativeElement
          .querySelector('[data-testid="content-viewer-source-body"]')
          .getAttribute('dir'),
      ).toBe('rtl');

      const english = create({ content: 'Hello', locale: 'en' });
      expect(english.componentInstance.dir()).toBe('ltr');
    });

    it('handles a region-tagged locale', () => {
      expect(create({ content: 'x', locale: 'ar-EG' }).componentInstance.dir()).toBe('rtl');
      expect(create({ content: 'x', locale: 'en-GB' }).componentInstance.dir()).toBe('ltr');
    });
  });

  it('reports an empty body rather than rendering an empty frame', () => {
    const empty = create({ content: '   ' });
    const host = empty.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="content-viewer-empty"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="content-viewer-frame"]')).toBeNull();
  });
});
