import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideTranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { ToastService } from '@core/notifications/toast.service';
import { ProductsApiService } from '../../../../services/products-api.service';
import { ProductImagesTabComponent } from './product-images-tab.component';

describe('Product gallery uploads', () => {
  const limit = 5 * 1024 * 1024;
  const formats = [
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'image/bmp',
    'image/pjpeg',
    'image/x-ms-bmp',
    'image/x-bmp',
  ];
  const uploadImage = vi.fn(() => of({ id: 42, url: '/images/gallery.jpg' }));
  let fixture: ComponentFixture<ProductImagesTabComponent>;

  function photo(type: string, size = limit): File {
    const file = new File(['photo'], 'gallery.' + type.split('/')[1], { type });
    return Object.defineProperty(file, 'size', { value: size });
  }

  beforeEach(() => {
    uploadImage.mockClear();
    TestBed.configureTestingModule({
      imports: [ProductImagesTabComponent],
      providers: [
        provideTranslateService(),
        { provide: SessionStore, useValue: { tenantAdmin: () => null } },
        { provide: PermissionService, useValue: { hasAny: () => true } },
        { provide: MatDialog, useValue: {} },
        { provide: ToastService, useValue: { success: vi.fn() } },
        { provide: ProductsApiService, useValue: { uploadImage } },
        {
          provide: I18nService,
          useValue: { instant: (key: string) => key, catalogueVersion: () => 1 },
        },
      ],
    });
    fixture = TestBed.createComponent(ProductImagesTabComponent);
    fixture.componentRef.setInput('productId', 12);
    fixture.detectChanges();
  });

  it('offers supported gallery formats in the picker without a wildcard or SVG', () => {
    const host: HTMLElement = fixture.nativeElement;
    const picker = host.querySelector<HTMLInputElement>('[data-testid="product-image-input"]');
    const types = picker?.accept.split(',');
    expect(types).toEqual(expect.arrayContaining(formats));
    expect(types).not.toContain('image/*');
    expect(types).not.toContain('image/svg+xml');
  });

  it.each(formats)('uploads %s at exactly 5 MiB', (type) => {
    const file = photo(type);
    fixture.componentInstance.onFiles([file]);
    expect(uploadImage).toHaveBeenCalledWith(12, file);
    expect(fixture.componentInstance.uploadError()).toBeNull();
  });

  it('rejects an SVG drop and a selection one byte over 5 MiB before upload', () => {
    const tab = fixture.componentInstance;
    const host: HTMLElement = fixture.nativeElement;
    const drop = new Event('drop', { bubbles: true, cancelable: true });
    Object.defineProperty(drop, 'dataTransfer', { value: { files: [photo('image/svg+xml')] } });
    host.querySelector('[data-testid="product-image-input"]')?.dispatchEvent(drop);
    expect(tab.uploadError()).toBe('products.images.errors.type');
    tab.onFiles([photo('image/png', limit + 1)]);
    expect(tab.uploadError()).toBe('products.images.errors.size');
    expect(uploadImage).not.toHaveBeenCalled();
  });
});
