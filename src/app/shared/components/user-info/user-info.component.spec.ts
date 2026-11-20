import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { UserInfoComponent } from './user-info.component';

@Component({
  imports: [UserInfoComponent],
  template: `<app-user-info [name]="name" subtitle="mali" [imageUrl]="imageUrl()" />`,
})
class Host {
  readonly name = 'Mohamed Ali';
  readonly imageUrl = signal<string | null>(null);
}

describe('UserInfoComponent', () => {
  beforeEach(() => TestBed.configureTestingModule({ imports: [Host] }));

  it('renders a circular avatar slot before the name, with initials when there is no photo', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const cell = (fixture.nativeElement as HTMLElement).querySelector(
      'app-media-cell',
    ) as HTMLElement;

    expect(cell.classList).toContain('user-info');
    expect(cell.classList).toContain('app-media-cell--circle');
    expect(cell.firstElementChild?.classList).toContain('app-media-cell__media');
    expect(
      (cell.querySelector('.app-media-cell__initials') as HTMLElement).dataset['initials'],
    ).toBe('MA');
    expect(cell.querySelector('.app-media-cell__name')?.textContent?.trim()).toBe('Mohamed Ali');
    expect(cell.querySelector('.app-media-cell__subtitle')?.textContent?.trim()).toBe('mali');
  });

  it('shows the photo when one is supplied', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.imageUrl.set('https://cdn.test/u.png');
    fixture.detectChanges();

    const img = (fixture.nativeElement as HTMLElement).querySelector('img') as HTMLImageElement;
    expect(img.getAttribute('src')).toBe('https://cdn.test/u.png');
    expect(img.getAttribute('alt')).toBe('');
  });
});
