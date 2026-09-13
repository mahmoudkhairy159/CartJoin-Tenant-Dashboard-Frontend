import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CustomizerComponent } from './customizer.component';
import { provideTranslateStub } from '../../../testing/translate.stub';

describe('CustomizerComponent', () => {
  let fixture: ComponentFixture<CustomizerComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CustomizerComponent],
      providers: [provideTranslateStub()],
    }).compileComponents();

    fixture = TestBed.createComponent(CustomizerComponent);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.nativeElement.remove();
  });

  const panel = (): HTMLElement => fixture.nativeElement.querySelector('#app-customizer-panel');
  const trigger = (): HTMLButtonElement => fixture.nativeElement.querySelector('.settings-btn');
  const heading = (): HTMLElement => fixture.nativeElement.querySelector('h5');

  function openPanel(): void {
    trigger().focus();
    trigger().click();
    fixture.detectChanges();
  }

  it('starts closed and inert', () => {
    expect(panel().hasAttribute('inert')).toBe(true);
    expect(trigger().getAttribute('aria-expanded')).toBe('false');
  });

  it('moves focus to the panel heading when opened', () => {
    openPanel();

    expect(panel().hasAttribute('inert')).toBe(false);
    expect(document.activeElement).toBe(heading());
  });

  it('closes on Escape and restores focus to the trigger', async () => {
    openPanel();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(panel().hasAttribute('inert')).toBe(true);
    expect(document.activeElement).toBe(trigger());
  });

  it('ignores Escape while already closed', async () => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.open()).toBe(false);
    expect(document.activeElement).not.toBe(trigger());
  });
});
