import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { I18nService } from '@core/i18n/i18n.service';
import { BidiTranslateComponent } from './bidi-translate.component';

describe('BidiTranslateComponent', () => {
  let fixture: ComponentFixture<BidiTranslateComponent>;
  const catalogueVersion = signal(0);
  let sentence: string;

  beforeEach(() => {
    sentence = 'تعطيل {{name}}؟';
    TestBed.configureTestingModule({
      imports: [BidiTranslateComponent],
      providers: [
        {
          provide: I18nService,
          useValue: {
            catalogueVersion,
            instant: (_key: string, params: Record<string, unknown>) =>
              sentence.replace(/\{\{(\w+)\}\}/g, (_match, key) => String(params[key] ?? '')),
          },
        },
      ],
    });
    fixture = TestBed.createComponent(BidiTranslateComponent);
    fixture.componentRef.setInput('key', 'confirm.disable');
  });

  it('isolates a Latin name and leaves Arabic punctuation outside it', () => {
    fixture.componentRef.setInput('params', { name: 'Demo Vendor Owner' });
    fixture.detectChanges();

    const name: HTMLElement = fixture.nativeElement.querySelector('bdi');
    expect(name.textContent).toBe('Demo Vendor Owner');
    expect(name.getAttribute('dir')).toBe('auto');
    expect(fixture.nativeElement.textContent).toBe('تعطيل Demo Vendor Owner؟');
  });

  it('renders HTML-like record names as literal text', () => {
    const name = '<img src=x onerror=alert(1)>';
    fixture.componentRef.setInput('params', { name });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('img')).toBeNull();
    expect(fixture.nativeElement.querySelector('bdi').textContent).toBe(name);
  });

  it('updates the sentence with the catalogue and isolates repeated IDs', () => {
    fixture.componentRef.setInput('params', { name: 'ORD-12' });
    fixture.detectChanges();
    sentence = 'Update {{name}} ({{name}})?';
    catalogueVersion.update((value) => value + 1);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('bdi')).toHaveLength(2);
    expect(fixture.nativeElement.textContent).toBe('Update ORD-12 (ORD-12)?');
  });
});
