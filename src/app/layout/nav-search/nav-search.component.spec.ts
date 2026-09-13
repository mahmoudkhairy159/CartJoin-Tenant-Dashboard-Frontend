import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatAutocompleteTrigger } from '@angular/material/autocomplete';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router, provideRouter } from '@angular/router';

import { signInAsOwner } from '../../../testing/session.stub';
import { provideTranslateStub } from '../../../testing/translate.stub';
import { NavSearchComponent } from './nav-search.component';

describe('NavSearchComponent', () => {
  let fixture: ComponentFixture<NavSearchComponent>;
  let router: Router;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NavSearchComponent],
      providers: [provideRouter([]), provideNoopAnimations(), provideTranslateStub()],
    }).compileComponents();

    // An owner role (permission_type ALL) so every nav link is visible.
    signInAsOwner();

    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(NavSearchComponent);
    await fixture.whenStable();
  });

  it('renders no hits until the operator types', () => {
    expect(fixture.componentInstance.hits()).toEqual([]);
  });

  it('matches nav links by their (translated) label, capped at eight hits', () => {
    // The translate stub echoes keys, so labels read as `nav.dashboard` etc.
    fixture.componentInstance.query.set('dashboard');
    const hits = fixture.componentInstance.hits();

    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((hit) => hit.text.toLowerCase().includes('dashboard'))).toBe(true);
    expect(hits.length).toBeLessThanOrEqual(8);
  });

  it('navigates to the first hit on submit and clears the query', () => {
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    fixture.componentInstance.query.set('dashboard');
    const route = fixture.componentInstance.hits()[0]!.route;

    fixture.debugElement
      .query(By.css('form'))
      .triggerEventHandler('submit', { preventDefault: () => undefined });

    expect(navigate).toHaveBeenCalledWith(route);
    expect(fixture.componentInstance.query()).toBe('');
  });

  it('leaves Enter to the autocomplete while its panel has a highlighted option', () => {
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    fixture.componentInstance.query.set('dashboard');
    const trigger = fixture.debugElement
      .query(By.directive(MatAutocompleteTrigger))
      .injector.get(MatAutocompleteTrigger);
    vi.spyOn(trigger, 'panelOpen', 'get').mockReturnValue(true);
    vi.spyOn(trigger, 'activeOption', 'get').mockReturnValue({} as never);

    fixture.debugElement
      .query(By.css('form'))
      .triggerEventHandler('submit', { preventDefault: () => undefined });

    expect(navigate).not.toHaveBeenCalled();
    expect(fixture.componentInstance.query()).toBe('dashboard');
  });

  it('clears the query and leaves the field on Escape', () => {
    const input = fixture.debugElement.query(By.css('input')).nativeElement as HTMLInputElement;
    const blur = vi.spyOn(input, 'blur');
    fixture.componentInstance.query.set('dashboard');

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    expect(fixture.componentInstance.query()).toBe('');
    expect(blur).toHaveBeenCalledTimes(1);
  });

  it('exposes focus() so the header can hand focus over', () => {
    const input = fixture.debugElement.query(By.css('input')).nativeElement as HTMLInputElement;
    const focus = vi.spyOn(input, 'focus');

    fixture.componentInstance.focus();

    expect(focus).toHaveBeenCalledTimes(1);
  });

  it('focuses the input on "/" unless a field already has focus', () => {
    const input = fixture.debugElement.query(By.css('input')).nativeElement as HTMLInputElement;
    const focus = vi.spyOn(input, 'focus');

    fixture.componentInstance.onSlash({
      target: document.body,
      preventDefault: () => undefined,
    } as unknown as KeyboardEvent);
    expect(focus).toHaveBeenCalledTimes(1);

    fixture.componentInstance.onSlash({
      target: document.createElement('textarea'),
      preventDefault: () => undefined,
    } as unknown as KeyboardEvent);
    expect(focus).toHaveBeenCalledTimes(1);
  });
});
