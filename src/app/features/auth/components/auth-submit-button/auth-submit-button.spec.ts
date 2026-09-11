import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AuthSubmitButtonComponent } from './auth-submit-button.component';

describe('AuthSubmitButtonComponent', () => {
  let fixture: ComponentFixture<AuthSubmitButtonComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AuthSubmitButtonComponent],
    });

    fixture = TestBed.createComponent(AuthSubmitButtonComponent);
    fixture.componentRef.setInput('label', 'Sign in');
  });

  it('shows the idle label and submits natively by default', () => {
    fixture.detectChanges();

    const button = fixture.nativeElement.querySelector('button');
    expect(button.type).toBe('submit');
    expect(button.textContent.trim()).toBe('Sign in');
    expect(button.disabled).toBe(false);
  });

  it('shows the busy label with a spinner while busy', () => {
    fixture.componentRef.setInput('busyLabel', 'Signing in…');
    fixture.componentRef.setInput('busy', true);
    fixture.detectChanges();

    const button = fixture.nativeElement.querySelector('button');
    expect(button.textContent).toContain('Signing in…');
    expect(button.querySelector('.auth-submit__spinner')).not.toBeNull();
    expect(button.getAttribute('aria-busy')).toBe('true');
  });

  it('falls back to the idle label when no busy label is given', () => {
    fixture.componentRef.setInput('busy', true);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('button').textContent).toContain('Sign in');
  });

  it('prefers the cooldown label over busy and idle', () => {
    fixture.componentRef.setInput('busy', true);
    fixture.componentRef.setInput('busyLabel', 'Signing in…');
    fixture.componentRef.setInput('cooldownLabel', 'Retry in 30s');
    fixture.detectChanges();

    const button = fixture.nativeElement.querySelector('button');
    expect(button.textContent).toContain('Retry in 30s');
    expect(button.textContent).not.toContain('Signing in');
  });

  it('emits pressed only for secondary type=button actions', () => {
    const spy = vi.fn();
    fixture.componentRef.setInput('type', 'button');
    fixture.componentInstance.pressed.subscribe(spy);
    fixture.detectChanges();

    fixture.nativeElement.querySelector('button').click();
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('does not emit pressed for a submit button (ngSubmit owns it)', () => {
    const spy = vi.fn();
    fixture.componentInstance.pressed.subscribe(spy);
    fixture.detectChanges();

    fixture.nativeElement.querySelector('button').click();
    expect(spy).not.toHaveBeenCalled();
  });

  it('can be disabled independently of busy', () => {
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('button').disabled).toBe(true);
  });
});
