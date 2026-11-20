import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { InvoiceNumberingReset } from '@domain/enums/invoice-numbering-reset';
import { apiUrl } from '../../../../../testing/api-url';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { InvoiceSettingsComponent } from './invoice-settings.component';

describe('InvoiceSettingsComponent', () => {
  function configure(): HttpTestingController {
    TestBed.configureTestingModule({
      imports: [InvoiceSettingsComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoopAnimations(),
        provideTranslateStub(),
      ],
    });
    return TestBed.inject(HttpTestingController);
  }

  function loadedSettings() {
    return {
      is_enabled: 0,
      numbering_reset: InvoiceNumberingReset.YEARLY,
      active_numbering_reset: InvoiceNumberingReset.MONTHLY,
      active_numbering_policy_version: 1,
      numbering_reset_effective_on: '2027-01-01',
      due_days: 30,
    };
  }

  it('shows the scheduled policy while omitting the legacy toggle from edits', () => {
    const http = configure();
    const fixture = TestBed.createComponent(InvoiceSettingsComponent);
    fixture.detectChanges();
    const settings = loadedSettings();
    const url = apiUrl('/invoice-settings');
    http.expectOne({ url, method: 'GET' }).flush({ data: settings, success: true });
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('[data-testid="invoice-settings-enabled"]'),
    ).toBeNull();
    expect(
      fixture.nativeElement.querySelector('[data-testid="invoice-numbering-effective-on"]')
        ?.textContent,
    ).toContain('2027-01-01');
    fixture.componentInstance.form.controls.legal_name.setValue('New legal name');
    fixture.componentInstance.submit();

    const save = http.expectOne({ url, method: 'PUT' });
    expect(save.request.body).toMatchObject({
      legal_name: 'New legal name',
      numbering_reset: InvoiceNumberingReset.YEARLY,
    });
    expect(save.request.body).not.toHaveProperty('is_enabled');
    save.flush({ data: settings, success: true });
    http.verify();
  });

  it('asks for confirmation only when the operator alters the loaded numbering policy', async () => {
    const http = configure();
    const fixture = TestBed.createComponent(InvoiceSettingsComponent);
    fixture.detectChanges();
    const settings = loadedSettings();
    const url = apiUrl('/invoice-settings');
    http.expectOne({ url, method: 'GET' }).flush({ data: settings, success: true });
    fixture.detectChanges();

    // Switching the select to a new policy schedules a real legal change —
    // the dialog asks first, and nothing is sent while it is open.
    fixture.componentInstance.form.controls.numbering_reset.setValue(InvoiceNumberingReset.NEVER);
    fixture.componentInstance.submit();
    await fixture.whenStable();
    http.expectNone({ url, method: 'PUT' });

    // Accepting the dialog sends the PUT with the new policy.
    const confirm = document.querySelector(
      'app-confirm-dialog button.tagus',
    ) as HTMLButtonElement | null;
    expect(confirm).not.toBeNull();
    confirm!.click();
    await fixture.whenStable();
    const save = http.expectOne({ url, method: 'PUT' });
    expect(save.request.body).toMatchObject({ numbering_reset: InvoiceNumberingReset.NEVER });
    save.flush({
      data: { ...settings, numbering_reset: InvoiceNumberingReset.NEVER },
      success: true,
    });
    http.verify();
  });
});
