import { isFormData, toRequestBody } from './request-body.util';

describe('toRequestBody', () => {
  it('returns a plain object when no file is attached', () => {
    const body = toRequestBody({ name: 'Acme', is_active: 1 });

    expect(isFormData(body)).toBe(false);
    expect(body).toEqual({ name: 'Acme', is_active: 1 });
  });

  it('drops a non-File image key from the JSON branch', () => {
    const body = toRequestBody({ name: 'Acme', image: undefined });

    expect(body).toEqual({ name: 'Acme' });
  });

  it('switches to FormData as soon as an image File is present', () => {
    const image = new File([new ArrayBuffer(8)], 'logo.png', { type: 'image/png' });
    const body = toRequestBody({ name: 'Acme', is_active: 0, image });

    expect(isFormData(body)).toBe(true);
    const formData = body as FormData;
    expect(formData.get('image')).toBe(image);
    expect(formData.get('name')).toBe('Acme');
    expect(formData.get('is_active')).toBe('0');
  });

  it('flattens nested locale bags to Laravel bracket keys', () => {
    const image = new File([new ArrayBuffer(8)], 'logo.png', { type: 'image/png' });
    const formData = toRequestBody({
      en: { name: 'Acme' },
      ar: { name: 'أكمي' },
      image,
    }) as FormData;

    expect(formData.get('en[name]')).toBe('Acme');
    expect(formData.get('ar[name]')).toBe('أكمي');
    // Never the "[object Object]" a plain String(value) would produce.
    expect(formData.get('en')).toBeNull();
  });

  it('omits undefined but sends null as the empty string that maps back to null', () => {
    const image = new File([new ArrayBuffer(8)], 'logo.png', { type: 'image/png' });
    const formData = toRequestBody({
      email: null,
      code: undefined,
      image,
    }) as FormData;

    expect(formData.get('email')).toBe('');
    expect(formData.has('code')).toBe(false);
  });
});
