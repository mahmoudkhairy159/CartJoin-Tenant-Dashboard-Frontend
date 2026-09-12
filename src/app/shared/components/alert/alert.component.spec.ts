import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideTranslateStub } from '../../../../testing/translate.stub';
import { AlertComponent, AlertTone } from './alert.component';

@Component({
  standalone: true,
  imports: [AlertComponent],
  template: `
    <app-alert
      [tone]="tone()"
      [dismissible]="dismissible()"
      (dismissed)="dismissedCount = dismissedCount + 1"
    >
      Something happened
    </app-alert>
  `,
})
class HostComponent {
  readonly tone = signal<AlertTone>('danger');
  readonly dismissible = signal(false);
  dismissedCount = 0;
}

describe('AlertComponent', () => {
  let fixture: ComponentFixture<HostComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [provideTranslateStub()],
    }).compileComponents();
    fixture = TestBed.createComponent(HostComponent);
    await fixture.whenStable();
  });

  function banner(): HTMLElement {
    return fixture.debugElement.query(By.css('.app-alert')).nativeElement as HTMLElement;
  }

  it('announces a danger alert assertively and takes focus', async () => {
    expect(banner().getAttribute('role')).toBe('alert');
    expect(banner().classList).toContain('app-alert--danger');
    await new Promise((resolve) => queueMicrotask(() => resolve(undefined)));
    expect(document.activeElement).toBe(banner());
  });

  it('uses the polite status role and a tone icon for non-danger tones', async () => {
    fixture.componentInstance.tone.set('success');
    await fixture.whenStable();

    expect(banner().getAttribute('role')).toBe('status');
    expect(banner().classList).toContain('app-alert--success');
    expect(fixture.debugElement.query(By.css('.ri-checkbox-circle-line'))).not.toBeNull();
    expect(banner().hasAttribute('tabindex')).toBe(false);
  });

  it('projects the message and emits dismissed from the close control', async () => {
    fixture.componentInstance.dismissible.set(true);
    await fixture.whenStable();

    expect(banner().textContent).toContain('Something happened');
    const close = fixture.debugElement.query(By.css('.app-alert__close'));
    expect(close).not.toBeNull();
    (close.nativeElement as HTMLButtonElement).click();
    expect(fixture.componentInstance.dismissedCount).toBe(1);
  });
});
