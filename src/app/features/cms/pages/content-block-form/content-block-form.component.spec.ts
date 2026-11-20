import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { ContentBlockType } from '@domain/enums/content-block-type';
import { STUB_LIVE_PREVIEW } from '../../components/cms-live-preview/cms-live-preview.stub';
import { ContentBlockFormComponent } from './content-block-form.component';
import { provideActivatedRouteStub } from '../../../../../testing/activated-route.stub';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

describe('ContentBlockFormComponent URL and preview guards', () => {
  let fixture: ComponentFixture<ContentBlockFormComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ContentBlockFormComponent],
      providers: [
        provideRouter([{ path: 'cms/content-blocks', children: [] }]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
        provideActivatedRouteStub(),
      ],
    }).overrideComponent(ContentBlockFormComponent, STUB_LIVE_PREVIEW);
    http = TestBed.inject(HttpTestingController);
    signInAsOwner();
    fixture = TestBed.createComponent(ContentBlockFormComponent);
    fixture.detectChanges();
    // The first render compiles the form's Material/editor tree, which can
    // exceed Vitest's 10s default hook timeout on a cold run.
  }, 60_000);

  afterEach(() => {
    http.match(() => true).forEach((request) => {
      if (!request.cancelled) request.flush({ success: true, statusCode: 200, data: null });
    });
  });

  const component = () => fixture.componentInstance;
  const controls = () => component().form.controls;
  const root = () => fixture.nativeElement as HTMLElement;
  const enBlock = () => component().liveDraft().en.block!;

  it('rejects an http image URL and shows the error under the field', () => {
    controls().image_url.setValue('http://cdn.example.com/a.png');
    controls().image_url.markAsTouched();
    fixture.detectChanges();

    expect(controls().image_url.hasError('cmsUrl')).toBe(true);
    const input = root().querySelector('[data-testid="cms-block-image-url"]') as HTMLInputElement;
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe('cms-block-image-error');
    expect(root().querySelector('#cms-block-image-error')?.textContent).toContain(
      'cmsEditorial.invalidImageUrl',
    );
  });

  it.each(['https://cdn.example.com/a.png', '/media/a.png', ''])('accepts image URL %j', (value) => {
    controls().image_url.setValue(value);
    expect(controls().image_url.valid).toBe(true);
  });

  it('validates link_url only while the block is an image CTA', () => {
    controls().link_url.setValue('javascript:alert(1)');
    expect(controls().link_url.valid).toBe(true);

    controls().type.setValue(ContentBlockType.IMAGE_CTA);
    expect(controls().link_url.hasError('cmsUrl')).toBe(true);

    controls().link_url.markAsTouched();
    fixture.detectChanges();
    expect(root().querySelector('#cms-block-link-url-error')?.textContent).toContain(
      'cmsEditorial.invalidLinkUrl',
    );

    controls().link_url.setValue('/page/sale');
    expect(controls().link_url.valid).toBe(true);
  });

  it('does not submit while a URL is invalid', () => {
    controls().key.setValue('hero');
    controls().image_url.setValue('data:image/png;base64,AAAA');
    component().submit();
    http.expectNone((request) => request.method === 'POST');
  });

  it.each([
    'javascript:alert(1)',
    'data:text/html,x',
    '//evil.example',
    '/\\evil.example',
    '/a b',
    'https://user:pw@example.com',
  ])('sends null URLs to the preview for %j', (value) => {
    controls().type.setValue(ContentBlockType.IMAGE_CTA);
    controls().link_url.setValue(value);
    controls().image_url.setValue(value);
    expect(enBlock().link_url).toBeNull();
    expect(enBlock().image_url).toBeNull();
  });

  it('sends null for an http image but keeps an http link', () => {
    controls().type.setValue(ContentBlockType.IMAGE_CTA);
    controls().image_url.setValue('http://cdn.example.com/a.png');
    controls().link_url.setValue('http://example.com/sale');
    expect(enBlock().image_url).toBeNull();
    expect(enBlock().link_url).toBe('http://example.com/sale');
  });

  it('forwards valid URLs to the preview, trimmed', () => {
    controls().image_url.setValue(' https://cdn.example.com/a.png ');
    controls().link_url.setValue('/page/sale');
    expect(enBlock().image_url).toBe('https://cdn.example.com/a.png');
    expect(enBlock().link_url).toBe('/page/sale');
  });

  it('sanitizes editor HTML before it reaches the preview', () => {
    controls().type.setValue(ContentBlockType.HTML);
    controls().en.controls.content.setValue(
      '<p onclick="steal()">Hi <a href="javascript:alert(1)">x</a></p>' +
        '<script>alert(1)</script><img src="x" onerror="steal()">',
    );
    const html = enBlock().rendered_html ?? '';

    expect(html).toContain('<p>Hi');
    expect(html).not.toMatch(/onclick|onerror|<script/iu);
    // Angular neutralises the link by prefixing `unsafe:`; no live javascript: href survives.
    expect(html).not.toMatch(/href="javascript:/iu);
  });
});
