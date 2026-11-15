import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CustomizerComponent } from './customizer.component';
import { CustomizerTriggerComponent } from './customizer-trigger.component';
import { CustomizerStateService } from './customizer-state.service';
import { provideTranslateStub } from '../../../testing/translate.stub';

@Component({
  standalone: true,
  imports: [CustomizerComponent, CustomizerTriggerComponent],
  template: '<header><app-customizer-trigger /></header><app-customizer />',
})
class HostComponent {}

describe('CustomizerComponent', () => {
  let fixture: ComponentFixture<HostComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [provideTranslateStub()],
    }).compileComponents();

    fixture = TestBed.createComponent(HostComponent);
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
    expect(trigger().getAttribute('aria-controls')).toBe(panel().id);
    expect(panel().closest('header')).toBeNull();
  });

  it('moves focus to the panel heading when opened', () => {
    openPanel();

    expect(panel().hasAttribute('inert')).toBe(false);
    expect(trigger().getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(heading());
  });

  it('closes on Escape and restores focus to the trigger', async () => {
    openPanel();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(panel().hasAttribute('inert')).toBe(true);
    expect(trigger().getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger());
  });

  it('ignores Escape while already closed', async () => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(TestBed.inject(CustomizerStateService).open()).toBe(false);
    expect(document.activeElement).not.toBe(trigger());
  });

  it('closes from the panel button and restores focus to the header trigger', () => {
    openPanel();
    fixture.nativeElement.querySelector('.settings-close').click();
    fixture.detectChanges();

    expect(panel().hasAttribute('inert')).toBe(true);
    expect(document.activeElement).toBe(trigger());
  });
});
