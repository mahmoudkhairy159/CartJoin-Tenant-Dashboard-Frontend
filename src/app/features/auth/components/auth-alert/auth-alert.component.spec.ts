import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { AuthAlertComponent } from './auth-alert.component';

describe('AuthAlertComponent', () => {
  let fixture: ComponentFixture<AuthAlertComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AuthAlertComponent],
      providers: [provideTranslateStub()],
    });

    fixture = TestBed.createComponent(AuthAlertComponent);
  });

  it('renders nothing without a message', () => {
    fixture.componentRef.setInput('message', null);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.app-alert')).toBeNull();
  });

  it('renders the translated message with the status role for success tone', () => {
    fixture.componentRef.setInput('message', 'auth.login.resetDone');
    fixture.componentRef.setInput('tone', 'success');
    fixture.detectChanges();

    const alert = fixture.nativeElement.querySelector('.app-alert');
    expect(alert.getAttribute('role')).toBe('status');
    expect(alert.classList).toContain('app-alert--success');
    expect(alert.textContent).toContain('auth.login.resetDone');
  });

  it('announces errors assertively with the alert role', () => {
    fixture.componentRef.setInput('message', 'auth.login.errors.invalid');
    fixture.detectChanges();

    const alert = fixture.nativeElement.querySelector('.app-alert');
    expect(alert.getAttribute('role')).toBe('alert');
    expect(alert.classList).toContain('app-alert--danger');
  });

  it('uses the auth validation message without translatable-form instructions', () => {
    fixture.componentRef.setInput('message', 'validation.summary');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.app-alert').textContent).toContain(
      'auth.validationSummary',
    );
    expect(fixture.nativeElement.querySelector('.app-alert').textContent).not.toContain(
      'validation.summary',
    );
  });

  it('moves focus to itself when a danger banner appears', async () => {
    fixture.componentRef.setInput('message', 'auth.login.errors.invalid');
    fixture.detectChanges();
    await fixture.whenStable(); // zoneless: effects + queued focus flush asynchronously

    const alert = fixture.nativeElement.querySelector('.app-alert');
    expect(document.activeElement).toBe(alert);
  });

  it('does not steal focus for non-danger tones', () => {
    fixture.componentRef.setInput('message', 'auth.recovery.verify.resent');
    fixture.componentRef.setInput('tone', 'success');
    fixture.detectChanges();
    fixture.detectChanges();

    const alert = fixture.nativeElement.querySelector('.app-alert');
    expect(document.activeElement).not.toBe(alert);
  });
});
