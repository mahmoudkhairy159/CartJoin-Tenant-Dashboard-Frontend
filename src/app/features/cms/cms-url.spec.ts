import { FormControl } from '@angular/forms';

import { cmsSafeUrl, cmsUrlValidator } from './cms-url';

describe('cmsSafeUrl', () => {
  it.each([
    '/page/about',
    '/collections/new?sort=price#top',
    'https://example.com/sale',
    'http://example.com/sale',
    'HTTPS://Example.com',
  ])('accepts %s', (value) => {
    expect(cmsSafeUrl(value)).toBe(value);
  });

  it('trims surrounding whitespace on accepted values', () => {
    expect(cmsSafeUrl('  /page/about  ')).toBe('/page/about');
  });

  it.each([
    ['javascript: scheme', 'javascript:alert(1)'],
    ['mixed-case javascript', 'JaVaScRiPt:alert(1)'],
    ['data: URL', 'data:text/html,<script>alert(1)</script>'],
    ['protocol-relative', '//evil.example/path'],
    ['slash-backslash', '/\\evil.example'],
    ['backslash in authority', 'https://example.com\\@evil.example'],
    ['embedded whitespace', '/page/about us'],
    ['tab', 'https://example.com/\tx'],
    ['newline smuggling', 'https://example.com/\njavascript:alert(1)'],
    ['credentials', 'https://user:pass@example.com/'],
    ['username only', 'https://user@example.com/'],
    ['missing host', 'https:///path'],
    ['bare relative path', 'page/about'],
    ['mailto', 'mailto:owner@example.com'],
    ['empty', ''],
  ])('rejects %s', (_label, value) => {
    expect(cmsSafeUrl(value)).toBeNull();
  });

  it('rejects null and undefined', () => {
    expect(cmsSafeUrl(null)).toBeNull();
    expect(cmsSafeUrl(undefined)).toBeNull();
  });

  describe('httpsOnly', () => {
    it('rejects an http image', () => {
      expect(cmsSafeUrl('http://cdn.example.com/a.png', { httpsOnly: true })).toBeNull();
    });

    it('accepts https and storefront-relative paths', () => {
      expect(cmsSafeUrl('https://cdn.example.com/a.png', { httpsOnly: true })).toBe(
        'https://cdn.example.com/a.png',
      );
      expect(cmsSafeUrl('/media/a.png', { httpsOnly: true })).toBe('/media/a.png');
    });

    it('still rejects the unsafe shapes', () => {
      expect(cmsSafeUrl('data:image/png;base64,AAAA', { httpsOnly: true })).toBeNull();
      expect(cmsSafeUrl('//cdn.example.com/a.png', { httpsOnly: true })).toBeNull();
    });
  });
});

describe('cmsUrlValidator', () => {
  it('treats an empty or blank value as valid (the fields are optional)', () => {
    expect(cmsUrlValidator()(new FormControl(''))).toBeNull();
    expect(cmsUrlValidator()(new FormControl('   '))).toBeNull();
    expect(cmsUrlValidator()(new FormControl(null))).toBeNull();
  });

  it('flags a value that fails the rule', () => {
    expect(cmsUrlValidator()(new FormControl('javascript:alert(1)'))).toEqual({ cmsUrl: true });
    expect(cmsUrlValidator({ httpsOnly: true })(new FormControl('http://cdn.example.com/a.png'))).toEqual({
      cmsUrl: true,
    });
  });

  it('passes a valid value', () => {
    expect(cmsUrlValidator()(new FormControl('/page/about'))).toBeNull();
    expect(cmsUrlValidator({ httpsOnly: true })(new FormControl('https://cdn.example.com/a.png'))).toBeNull();
  });
});
