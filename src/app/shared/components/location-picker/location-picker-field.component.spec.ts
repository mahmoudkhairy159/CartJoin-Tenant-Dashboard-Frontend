import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of } from 'rxjs';

import { LatLng } from '@core/maps/geocoding.service';
import { GoogleMapsLoader } from '@core/maps/google-maps-loader.service';
import { provideTranslateStub } from '../../../../testing/translate.stub';
import { LocationPickerFieldComponent } from './location-picker-field.component';

@Component({
  standalone: true,
  imports: [ReactiveFormsModule, LocationPickerFieldComponent],
  template: `
    <app-location-picker-field
      [formControl]="control"
      label="Location"
      [displayLabel]="storedAddress()"
      [locales]="['en', 'ar']"
      (addressesResolved)="resolved = $event"
    />
  `,
})
class HostComponent {
  readonly control = new FormControl<LatLng | null>(null, { validators: [Validators.required] });
  readonly storedAddress = signal<string | null>(null);
  resolved: Partial<Record<string, string>> | null = null;
}

describe('LocationPickerFieldComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let dialog: { open: ReturnType<typeof vi.fn> };
  let loader: { isConfigured: boolean };

  function setup(configured = true): void {
    // I18nService persists the selected language. Language-switcher specs may
    // run in the same worker first, so pin this test host to its declared
    // English expectation instead of inheriting order-dependent localStorage.
    localStorage.setItem('ui.language', JSON.stringify('en'));
    loader = { isConfigured: configured };
    dialog = { open: vi.fn(() => ({ afterClosed: () => of(undefined) })) };

    TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: MatDialog, useValue: dialog },
        { provide: GoogleMapsLoader, useValue: loader },
      ],
    });

    fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
  }

  afterEach(() => TestBed.resetTestingModule());

  it('renders the trigger pill even when no Maps key is configured', () => {
    setup(false);

    // The pill must not be swapped out for another control: a missing key is
    // a configuration problem, not a missing feature.
    expect(query('[data-testid="open-location-picker"]')).not.toBeNull();
    expect(text()).toContain('locationPicker.keyMissing');
  });

  it('shows the placeholder while no point is selected', () => {
    setup();

    expect(text()).toContain('locationPicker.empty');
  });

  it('shows the stored address rather than raw coordinates once a point is set', () => {
    setup();
    fixture.componentInstance.storedAddress.set('7 Haret Abou Qedra, Abdeen, Cairo');
    fixture.componentInstance.control.setValue({ latitude: 30.0444, longitude: 31.2357 });
    fixture.detectChanges();

    expect(text()).toContain('7 Haret Abou Qedra, Abdeen, Cairo');
    expect(text()).not.toContain('30.0444');
  });

  it('falls back to coordinates when the point has no address', () => {
    setup();
    fixture.componentInstance.control.setValue({ latitude: 30.0444, longitude: 31.2357 });
    fixture.detectChanges();

    expect(text()).toContain('30.0444');
    expect(text()).toContain('31.2357');
  });

  it('writes the confirmed point and emits the geocoded addresses', () => {
    setup();
    dialog.open.mockReturnValueOnce({
      afterClosed: () =>
        of({
          latitude: 30.0444,
          longitude: 31.2357,
          addresses: { en: 'Downtown Cairo', ar: 'وسط القاهرة' },
        }),
    });

    click('[data-testid="open-location-picker"]');

    expect(fixture.componentInstance.control.value).toEqual({
      latitude: 30.0444,
      longitude: 31.2357,
    });
    expect(fixture.componentInstance.resolved).toEqual({
      en: 'Downtown Cairo',
      ar: 'وسط القاهرة',
    });
    // The active English UI locale wins for the pill's label.
    expect(text()).toContain('Downtown Cairo');
  });

  it('leaves the control untouched when the dialog is cancelled', () => {
    setup();
    fixture.componentInstance.control.setValue({ latitude: 1, longitude: 2 });
    fixture.detectChanges();

    click('[data-testid="open-location-picker"]');

    expect(fixture.componentInstance.control.value).toEqual({ latitude: 1, longitude: 2 });
    expect(fixture.componentInstance.resolved).toBeNull();
    // Opening and dismissing still counts as a visit, so validation can show.
    expect(fixture.componentInstance.control.touched).toBe(true);
  });

  it('surfaces the required error once touched, linked to the trigger', () => {
    setup();
    fixture.componentInstance.control.markAsTouched();
    fixture.detectChanges();

    const trigger = query('[data-testid="open-location-picker"]') as HTMLElement;
    expect(trigger.getAttribute('aria-invalid')).toBe('true');
    expect(text()).toContain('validation.required');
    expect(query(`[id="${trigger.getAttribute('aria-describedby')}"]`)).not.toBeNull();
  });

  it('clears a stale address label when the control is reset', () => {
    setup();
    dialog.open.mockReturnValueOnce({
      afterClosed: () =>
        of({ latitude: 30, longitude: 31, addresses: { en: 'Somewhere' } }),
    });
    click('[data-testid="open-location-picker"]');
    expect(text()).toContain('Somewhere');

    fixture.componentInstance.control.reset();
    fixture.detectChanges();

    expect(text()).not.toContain('Somewhere');
    expect(text()).toContain('locationPicker.empty');
  });

  it('keeps the reticle inside the pill instead of Tagus leading-icon absolute offsets', () => {
    setup();

    const icon = query('.location-picker__icon') as HTMLElement;
    expect(icon).not.toBeNull();
    // Tagus `.tagus-form-group i` uses position:absolute; left/right:-38px. If
    // that leaked through, clicks on the sidebar expansion chevron (RTL) would
    // hit this icon and open the map dialog.
    expect(getComputedStyle(icon).position).toBe('static');
  });

  function click(selector: string): void {
    (query(selector) as HTMLElement).click();
    fixture.detectChanges();
  }

  function query(selector: string): Element | null {
    return (fixture.nativeElement as HTMLElement).querySelector(selector);
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
});
