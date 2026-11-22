import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';

import { MediaCellComponent, MediaCellShape } from './media-cell.component';

@Component({
  imports: [MediaCellComponent],
  template: `<app-media-cell
    [name]="name()"
    [subtitle]="subtitle()"
    [imageUrl]="imageUrl()"
    [shape]="shape()"
    [layout]="layout()"
    icon="ri-store-2-line"
    ><span class="chip">VIP</span></app-media-cell
  >`,
})
class Host {
  readonly name = signal<string | null>('Mohamed Ali');
  readonly subtitle = signal<string | null>('mali');
  readonly imageUrl = signal<string | null>(null);
  readonly shape = signal<MediaCellShape>('rounded');
  readonly layout = signal<'identity' | 'image'>('identity');
}

function render() {
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const cell = el.querySelector('app-media-cell') as HTMLElement;
  return { fixture, el, cell };
}

describe('MediaCellComponent', () => {
  beforeEach(() => TestBed.configureTestingModule({ imports: [Host] }));

  it('renders the media slot before the text so it sits at the inline-start', () => {
    const { cell } = render();

    expect(cell.classList).toContain('app-media-cell');
    expect(cell.children[0]?.classList).toContain('app-media-cell__media');
    expect(cell.children[1]?.classList).toContain('app-media-cell__text');
  });

  it('always renders a media slot: icon fallback for rounded media without an image', () => {
    const { cell } = render();

    expect(cell.querySelector('img')).toBeNull();
    const icon = cell.querySelector('.app-media-cell__media i') as HTMLElement;
    expect(icon.classList).toContain('ri-store-2-line');
    expect(cell.querySelector('.app-media-cell__media')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('announces the translated fallback in a dedicated image cell', () => {
    TestBed.configureTestingModule({ providers: [provideTranslateService()] });
    const translations = TestBed.inject(TranslateService);
    translations.setTranslation('en', { imagePreview: { empty: 'No image available' } });
    translations.use('en');
    const { fixture, cell } = render();
    fixture.componentInstance.layout.set('image');
    fixture.detectChanges();

    expect(cell.querySelector('[role="img"]')?.getAttribute('aria-label')).toBe('No image available');
    expect(cell.querySelector('.app-media-cell__text')).toBeNull();
  });

  it('falls back to initials for circles, kept out of the text content', () => {
    const { fixture, cell } = render();
    fixture.componentInstance.shape.set('circle');
    fixture.detectChanges();

    const initials = cell.querySelector('.app-media-cell__initials') as HTMLElement;
    expect(initials.dataset['initials']).toBe('MA');
    expect(initials.textContent?.trim()).toBe('');
    expect(cell.classList).toContain('app-media-cell--circle');
    expect(cell.classList).toContain('app-media-cell--initials');
  });

  it('renders a decorative lazy image and falls back when it fails to load', () => {
    const { fixture, cell } = render();
    fixture.componentInstance.imageUrl.set('https://cdn.test/a.png');
    fixture.detectChanges();

    const img = cell.querySelector('img') as HTMLImageElement;
    expect(img.getAttribute('src')).toBe('https://cdn.test/a.png');
    expect(img.getAttribute('alt')).toBe('');
    expect(img.getAttribute('loading')).toBe('lazy');
    expect(img.getAttribute('decoding')).toBe('async');

    img.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(cell.querySelector('img')).toBeNull();
    expect(cell.querySelector('.app-media-cell__media i')).not.toBeNull();

    // A different URL gets a fresh attempt.
    fixture.componentInstance.imageUrl.set('https://cdn.test/b.png');
    fixture.detectChanges();
    expect(cell.querySelector('img')?.getAttribute('src')).toBe('https://cdn.test/b.png');
  });

  it('isolates the name and subtitle and keeps projected chips in the title row', () => {
    const { fixture, cell } = render();

    const name = cell.querySelector('.app-media-cell__name') as HTMLElement;
    expect(name.tagName).toBe('BDI');
    expect(name.textContent?.trim()).toBe('Mohamed Ali');
    expect(name.getAttribute('title')).toBe('Mohamed Ali');
    expect(cell.querySelector('.app-media-cell__title .chip')?.textContent).toBe('VIP');
    expect(cell.querySelector('.app-media-cell__subtitle')?.textContent?.trim()).toBe('mali');

    fixture.componentInstance.subtitle.set(null);
    fixture.detectChanges();
    expect(cell.querySelector('.app-media-cell__subtitle')).toBeNull();
  });
});
