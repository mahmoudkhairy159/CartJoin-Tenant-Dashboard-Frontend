import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';

import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { StorefrontSettingsComponent } from './storefront-settings.component';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

describe('StorefrontSettingsComponent', () => {
  let fixture: ComponentFixture<StorefrontSettingsComponent>;
  let http: HttpTestingController;
  const savedLinks = {
    facebook: 'https://www.facebook.com/shop',
    'shop.profile': 'https://www.instagram.com/shop',
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [StorefrontSettingsComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateStub(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    signInAsOwner();

    fixture = TestBed.createComponent(StorefrontSettingsComponent);
    fixture.detectChanges();
    http
      .expectOne(apiUrl('/storefront/measurement/policy'))
      .flush({
        success: true,
        statusCode: 200,
        data: {
          scope_key: 'a'.repeat(64),
          enabled: false,
          notice_version: 1,
          notice: { en: 'Optional measurement', ar: 'قياس اختياري' },
          journey_seconds: 86400,
        },
      });
    http
      .expectOne((r) => r.url === apiUrl('/storefront/settings'))
      .flush({
        success: true,
        statusCode: 200,
        data: {
          announcement_bar_enabled: false,
          announcement_bar_text: '',
          announcement_bar_url: '',
          maintenance_mode: false,
          maintenance_message: '',
          cookie_consent_enabled: false,
          footer_copyright_text: '',
          logo: 'storefront/legacy-logo.png',
          logo_url: 'https://assets.example.test/legacy-logo.png',
          favicon: 'https://assets.example.test/favicon.png',
          favicon_url: 'https://assets.example.test/favicon.png',
          social_links: savedLinks,
        },
      });
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  /**
   * `announcement_bar_url` is a real `UpdateStorefrontSettingsRequest` key.
   * Before this a 422 reached only the page alert and no control was marked.
   */
  it('marks the named control when the server answers 422', () => {
    const component = fixture.componentInstance;
    component.form.controls.announcement_bar_url.setValue('/shop');
    component.submit();

    http
      .expectOne((r) => r.url === apiUrl('/storefront/settings') && r.method === 'PUT')
      .flush(
        {
          success: false,
          statusCode: 422,
          message: 'The given data was invalid.',
          errors: { announcement_bar_url: ['The announcement bar url is too long.'] },
        },
        { status: 422, statusText: 'Unprocessable Content' },
      );
    fixture.detectChanges();

    expect(component.form.controls.announcement_bar_url.hasError('api')).toBe(true);
    expect(component.controlError('announcement_bar_url')).toBe(
      'The announcement bar url is too long.',
    );
    expect(
      fixture.nativeElement
        .querySelector('[data-testid="announcement-url-error"]')
        ?.textContent?.trim(),
    ).toBe('The announcement bar url is too long.');
  });

  it('loads saved links and adds a row that saves as part of the existing map', () => {
    const component = fixture.componentInstance;
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector<HTMLInputElement>('#social-platform-0')?.value).toBe('facebook');
    expect(host.querySelector<HTMLInputElement>('#social-url-1')?.value).toBe(
      savedLinks['shop.profile'],
    );
    expect(component.hasUnsavedChanges()).toBe(false);

    host.querySelector<HTMLButtonElement>('[data-testid="add-social-link"]')?.click();
    fixture.detectChanges();
    expect(document.activeElement?.id).toBe('social-platform-2');
    expect(component.hasUnsavedChanges()).toBe(true);
    component.socialLinks
      .at(2)
      .setValue({ platform: 'tiktok', url: 'https://www.tiktok.com/@shop?a=b' });
    component.submit();

    const request = http.expectOne(
      (r) => r.url === apiUrl('/storefront/settings') && r.method === 'PUT',
    );
    expect(request.request.body.social_links).toEqual({
      ...savedLinks,
      tiktok: 'https://www.tiktok.com/@shop?a=b',
    });
    expect(request.request.body).not.toHaveProperty('logo');
    expect(request.request.body).not.toHaveProperty('favicon');
    request.flush({
      success: true,
      statusCode: 200,
      data: { social_links: request.request.body.social_links },
    });
    expect(component.socialLinks.length).toBe(3);
    expect(component.hasUnsavedChanges()).toBe(false);
  });

  it('marks an invalid URL on its own row without submitting', () => {
    const component = fixture.componentInstance;
    const host: HTMLElement = fixture.nativeElement;
    component.addSocialLink();
    component.socialLinks.at(2).setValue({ platform: 'tiktok', url: 'tiktok.com/@shop' });
    fixture.detectChanges();
    component.submit();
    fixture.detectChanges();

    expect(component.busy()).toBe(false);
    expect(host.querySelector('#social-url-2-error')?.textContent?.trim()).toBe(
      'storefront.settings.socialLinks.invalidUrl',
    );
    expect(document.activeElement?.id).toBe('social-url-2');
  });

  it('rejects a duplicate platform instead of silently overwriting an existing URL', () => {
    const component = fixture.componentInstance;
    component.addSocialLink();
    component.socialLinks
      .at(2)
      .setValue({ platform: ' facebook ', url: 'https://facebook.com/another' });
    fixture.detectChanges();
    component.submit();

    expect(component.busy()).toBe(false);
    expect(component.socialLinks.at(2).controls.platform.getError('api')).toBe(
      'storefront.settings.socialLinks.duplicate',
    );
  });

  it('sends null after the operator removes every link', () => {
    const component = fixture.componentInstance;
    const host: HTMLElement = fixture.nativeElement;
    for (let i = 0; i < 2; i++) {
      host.querySelector<HTMLButtonElement>('[data-testid="remove-social-link-0"]')?.click();
      fixture.detectChanges();
    }
    expect(component.hasUnsavedChanges()).toBe(true);
    component.submit();

    const request = http.expectOne(
      (r) => r.url === apiUrl('/storefront/settings') && r.method === 'PUT',
    );
    expect(request.request.body.social_links).toBeNull();
    request.flush({ success: true, statusCode: 200, data: { social_links: null } });
  });

  it('maps a Laravel link error to the URL field for that platform', () => {
    const component = fixture.componentInstance;
    component.submit();
    http
      .expectOne((r) => r.url === apiUrl('/storefront/settings') && r.method === 'PUT')
      .flush(
        {
          success: false,
          statusCode: 422,
          errors: { 'social_links.shop.profile': ['Invalid profile URL.'] },
        },
        { status: 422, statusText: 'Unprocessable Content' },
      );
    fixture.detectChanges();

    expect(component.socialLinks.at(1).controls.url.getError('api')).toBe('Invalid profile URL.');
    expect(component.socialLinks.at(0).controls.url.hasError('api')).toBe(false);
  });

  it('uploads a replacement logo and persists it only when settings are saved', () => {
    const component = fixture.componentInstance;
    const host: HTMLElement = fixture.nativeElement;
    const logo = new File(['image'], 'header.png', { type: 'image/png' });
    const url = 'https://assets.example.test/new-logo.png';
    expect(host.querySelector<HTMLImageElement>('.storefront-settings__asset img')?.src).toBe(
      'https://assets.example.test/legacy-logo.png',
    );
    component.uploadBranding('logo', [logo]);
    component.submit();
    http.expectNone((r) => r.method === 'PUT');

    const upload = http.expectOne(
      (r) => r.url === apiUrl('/storefront/design/assets') && r.method === 'POST',
    );
    expect(upload.request.body.get('asset')).toBe('logo_url');
    expect(upload.request.body.get('file')).toBe(logo);
    upload.flush({ success: true, statusCode: 200, data: { url } });
    expect(component.brandingPreview('logo')).toBe(url);
    expect(component.hasUnsavedChanges()).toBe(true);
    http.expectNone((r) => r.method === 'PUT');

    component.clearBranding('favicon');
    component.submit();

    const request = http.expectOne(
      (r) => r.url === apiUrl('/storefront/settings') && r.method === 'PUT',
    );
    expect(request.request.body).toMatchObject({ logo: url, favicon: null });
    request.flush({
      success: true,
      statusCode: 200,
      data: { logo: url, logo_url: url, favicon: null, favicon_url: null },
    });
    fixture.detectChanges();
    expect(component.brandingPreview('logo')).toBe(url);
    expect(component.brandingPreview('favicon')).toBeNull();
  });

  it('keeps the existing favicon when a file is invalid or the upload fails', () => {
    const component = fixture.componentInstance;
    component.uploadBranding('favicon', [
      new File(['svg'], 'favicon.svg', { type: 'image/svg+xml' }),
    ]);
    http.expectNone(apiUrl('/storefront/design/assets'));
    expect(component.brandingUploadErrors().favicon).toBe('storefront.design.uploadInvalid');

    component.uploadBranding('favicon', [new File(['icon'], 'favicon.png', { type: 'image/png' })]);
    const upload = http.expectOne(apiUrl('/storefront/design/assets'));
    expect(upload.request.body.get('asset')).toBe('favicon_url');
    upload.flush(
      { success: false, statusCode: 422, errors: { file: ['The image could not be read.'] } },
      { status: 422, statusText: 'Unprocessable Content' },
    );
    expect(component.brandingUploadErrors().favicon).toBe('The image could not be read.');
    expect(component.brandingPreview('favicon')).toBe('https://assets.example.test/favicon.png');
    expect(component.hasUnsavedChanges()).toBe(false);
  });

  it('includes the changed guest policy without replaying an untouched maintenance value', () => {
    const component = fixture.componentInstance;
    const control = component.form.controls.guest_checkout_enabled;
    control.setValue(false);
    control.markAsDirty();

    component.submit();
    const request = http.expectOne(
      (r) => r.url === apiUrl('/storefront/settings') && r.method === 'PUT',
    );
    expect(request.request.body.guest_checkout_enabled).toBe(false);
    expect(request.request.body).not.toHaveProperty('maintenance_mode');
    request.flush({ success: true, statusCode: 200, data: null });
  });

  it('sends the loaded revision and preserves an unsaved change after a conflict', () => {
    const component = fixture.componentInstance;
    component.settingsRevision.set('12');
    const control = component.form.controls.guest_checkout_enabled;
    control.setValue(false);
    control.markAsDirty();

    component.submit();
    const request = http.expectOne(
      (r) => r.url === apiUrl('/storefront/settings') && r.method === 'PUT',
    );
    expect(request.request.headers.get('X-Settings-Revision')).toBe('12');
    request.flush(
      { success: false, statusCode: 409, errors: { code: 'settings_revision_conflict' } },
      { status: 409, statusText: 'Conflict' },
    );

    expect(component.revisionConflict()).toBe(true);
    expect(control.value).toBe(false);
    expect(control.dirty).toBe(true);
    expect(component.formError()).toBe('settingsRevision.conflict');
    component.submit();
    http.expectNone((r) => r.method === 'PUT');
  });

  it('requires announcement text before enabling the bar', () => {
    const component = fixture.componentInstance;
    component.form.controls.announcement_bar_enabled.setValue(true);
    component.submit();

    expect(component.controlError('announcement_bar_text')).toBe('validation.required');
    expect(component.busy()).toBe(false);
  });
});
