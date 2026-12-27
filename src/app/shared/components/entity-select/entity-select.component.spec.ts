import { SessionStore } from '@core/auth/session.store';
import { EntitySelectOptionsService } from './entity-select-options.service';
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatAutocompleteTrigger } from '@angular/material/autocomplete';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { By } from '@angular/platform-browser';
import { Observable, Subject, of, throwError } from 'rxjs';

import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { setControlApiError } from '@shared/forms/form-errors';
import { provideTranslateStub } from '../../../../testing/translate.stub';
import {
  EntitySelectComponent,
  EntitySelectQuery,
  EntitySelectSource,
} from './entity-select.component';

@Component({
  standalone: true,
  imports: [EntitySelectComponent, ReactiveFormsModule],
  template: `
    <app-entity-select
      label="Role"
      placeholder="Search roles"
      [formControl]="control"
      [source]="source"
      [selectedOption]="seed()"
    />
  `,
})
class EntitySelectHostComponent {
  readonly control = new FormControl<number | null>(null, Validators.required);
  readonly requests: EntitySelectQuery[] = [];
  readonly seed = signal<DropdownOption | null>(null);

  /**
   * `sourceImpl` is swappable so a test can change what the picker resolves
   * without rebinding `[source]` — the bound wrapper stays referentially
   * stable, and the component reads through it on every fetch.
   */
  sourceImpl: EntitySelectSource = (
    query: EntitySelectQuery,
  ): Observable<Paginated<DropdownOption> | undefined> => {
    this.requests.push(query);
    return of({
      items: [{ id: 3, name: query.search ? 'Operations' : 'Catalog Manager' }],
      pagination: {
        total: 1,
        per_page: query.per_page,
        current_page: 1,
        last_page: 1,
        from: 1,
        to: 1,
      },
    });
  };

  source: EntitySelectSource = (query: EntitySelectQuery) => this.sourceImpl(query);
}

describe('EntitySelectComponent', () => {
  let fixture: ComponentFixture<EntitySelectHostComponent>;
  let host: EntitySelectHostComponent;

  beforeEach(async () => {
    vi.useFakeTimers();

    await TestBed.configureTestingModule({
      imports: [EntitySelectHostComponent],
      providers: [provideNoopAnimations(), provideTranslateStub()],
    }).compileComponents();

    fixture = TestBed.createComponent(EntitySelectHostComponent);
    host = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('uses a payload label for a selected id outside the lookup window without changing the value', () => {
    host.control.setValue(1700);
    fixture.detectChanges();
    expect(inputValue()).toBe('#1700');
    host.seed.set({ id: 1700, name: 'Furniture' });
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
    expect(inputValue()).toBe('Furniture');
    expect(host.control.value).toBe(1700);
    expect(host.control.dirty).toBe(false);
  });

  it('resolves a missing ID once across pickers and reuses its cached label', () => {
    const response = new Subject<DropdownOption | undefined>();
    const resolve = vi.fn(() => response.asObservable());
    host.source.resolve = resolve;
    host.control.setValue(22);
    const second = TestBed.createComponent(EntitySelectComponent);
    second.componentRef.setInput('label', 'Product');
    second.componentRef.setInput('source', host.source);
    second.detectChanges();
    second.componentInstance.writeValue(22);
    expect(resolve).toHaveBeenCalledExactlyOnceWith(22);
    expect(entitySelect().searchText()).toBe('#22');

    response.next({ id: 22, name: 'Oak chair' });
    response.complete();
    fixture.detectChanges();
    second.detectChanges();
    expect(inputValue()).toBe('Oak chair');
    expect(second.componentInstance.searchText()).toBe('Oak chair');
    expect(host.control.value).toBe(22);
    expect(host.control.pristine).toBe(true);
    // Resolved inactive/out-of-page records label the selection without entering the choice feed.
    expect(
      entitySelect()
        .options()
        .some((option) => option.id === 22),
    ).toBe(false);
    host.control.setValue(null);
    host.control.setValue(22);
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(entitySelect().searchText()).toBe('Oak chair');
  });

  it('isolates cached IDs by source and clears labels when the signed-in session changes', () => {
    const labels = TestBed.inject(EntitySelectOptionsService);
    const first = Object.assign(host.source, {
      resolve: vi.fn(() => of({ id: 22, name: 'Oak chair' })),
    });
    const second = Object.assign((query: EntitySelectQuery) => host.sourceImpl(query), {
      resolve: vi.fn(() => of({ id: 22, name: 'Furniture' })),
    });
    const received: string[] = [];
    labels.resolve(first, 22).subscribe((option) => received.push(option!.name));
    labels.resolve(second, 22).subscribe((option) => received.push(option!.name));
    labels.resolve(first, 22).subscribe((option) => received.push(option!.name));
    expect(received).toEqual(['Oak chair', 'Furniture', 'Oak chair']);
    expect(first.resolve).toHaveBeenCalledTimes(1);
    TestBed.inject(SessionStore).setCredential({
      token: 'test-session',
      expiresAt: 1,
      refreshableUntil: 2,
    });
    labels.resolve(first, 22).subscribe();
    expect(first.resolve).toHaveBeenCalledTimes(2);
  });

  it('does not cache failed ID lookups and permits a later retry', () => {
    const resolve = vi
      .fn()
      .mockReturnValueOnce(throwError(() => new Error('temporary error')))
      .mockReturnValueOnce(of({ id: 22, name: 'Oak chair' }));
    host.source.resolve = resolve;
    host.control.setValue(22);
    expect(entitySelect().searchText()).toBe('#22');
    expect(entitySelect().loading()).toBe(false);
    host.control.setValue(null);
    host.control.setValue(22);
    expect(resolve).toHaveBeenCalledTimes(2);
    expect(entitySelect().searchText()).toBe('Oak chair');
  });

  it('ignores a late label after the operator starts a new search', () => {
    const response = new Subject<DropdownOption | undefined>();
    host.source.resolve = () => response.asObservable();
    host.control.setValue(22);
    const input = fixture.nativeElement.querySelector('input[matInput]') as HTMLInputElement;
    input.value = 'table';
    input.dispatchEvent(new Event('input'));
    response.next({ id: 22, name: 'Oak chair' });
    response.complete();
    fixture.detectChanges();
    expect(inputValue()).toBe('table');
    expect(host.control.value).toBeNull();
  });

  it('loads options from the provided list-dropdown source with per_page=20', () => {
    expect(host.requests).toEqual([{ per_page: 20 }]);
    expect(entitySelect().options()).toEqual([{ id: 3, name: 'Catalog Manager' }]);
  });

  it('passes search to the source instead of filtering client-side', () => {
    const input = fixture.nativeElement.querySelector('input[matInput]') as HTMLInputElement;

    input.value = 'ops';
    input.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(300);
    fixture.detectChanges();

    expect(host.requests).toContainEqual({ search: 'ops', per_page: 20 });
    expect(entitySelect().options()).toEqual([{ id: 3, name: 'Operations' }]);
  });

  it('removes previous options on input and ignores a late result during the next debounce', () => {
    const pending = new Subject<Paginated<DropdownOption> | undefined>();
    const ready = host.sourceImpl;
    host.sourceImpl = () => pending;
    const input = fixture.nativeElement.querySelector('input[matInput]') as HTMLInputElement;
    input.value = 'cat';
    input.dispatchEvent(new Event('input'));
    expect(entitySelect().options()).toEqual([]);
    expect(entitySelect().loading()).toBe(true);
    vi.advanceTimersByTime(300);

    host.sourceImpl = ready;
    input.value = 'ops';
    input.dispatchEvent(new Event('input'));
    pending.next({
      items: [{ id: 9, name: 'Catalog Editor' }],
      pagination: { total: 1, per_page: 20, current_page: 1, last_page: 1, from: 1, to: 1 },
    });
    pending.complete();
    expect(entitySelect().options()).toEqual([]);
    expect(entitySelect().loading()).toBe(true);
    vi.advanceTimersByTime(300);
    expect(entitySelect().options()).toEqual([{ id: 3, name: 'Operations' }]);
    expect(entitySelect().loading()).toBe(false);
  });

  it('stays busy when a saved label resolves before the option list', () => {
    const pending = new Subject<Paginated<DropdownOption> | undefined>();
    host.sourceImpl = () => pending;
    host.source.resolve = () => of({ id: 8, name: 'Support' });
    const input = fixture.nativeElement.querySelector('input[matInput]') as HTMLInputElement;
    input.value = 'sup';
    input.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(300);
    host.control.setValue(8);

    expect(entitySelect().searchText()).toBe('Support');
    expect(entitySelect().loading()).toBe(true);
    pending.complete();
    expect(entitySelect().loading()).toBe(false);
  });

  it('clears a pending search when a new parent disables the picker', () => {
    const picker = TestBed.createComponent(EntitySelectComponent);
    picker.componentRef.setInput('label', 'City');
    picker.componentRef.setInput('source', host.source);
    picker.componentRef.setInput('reloadToken', 9);
    TestBed.tick();
    const input = picker.nativeElement.querySelector('input[matInput]') as HTMLInputElement;
    input.value = 'Old city';
    input.dispatchEvent(new Event('input'));
    TestBed.tick();
    expect(picker.componentInstance.searchText()).toBe('Old city');
    picker.componentInstance.setDisabledState(true);
    picker.componentRef.setInput('reloadToken', null);
    TestBed.tick();
    vi.advanceTimersByTime(300);

    expect(input.disabled).toBe(true);
    expect(picker.componentInstance.searchText()).toBe('');
    expect(input.value).toBe('');
    expect(host.requests.some((query) => query.search === 'Old city')).toBe(false);
  });

  it('degrades a failed option lookup to an empty list without an unhandled error', () => {
    host.sourceImpl = () => throwError(() => new Error('temporary lookup failure'));
    const input = fixture.nativeElement.querySelector('input[matInput]') as HTMLInputElement;

    input.value = 'slow';
    input.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(300);
    fixture.detectChanges();

    expect(entitySelect().options()).toEqual([]);
    expect(entitySelect().loading()).toBe(false);
  });

  it('integrates with a required form control', () => {
    host.control.markAsTouched();
    fixture.detectChanges();

    expect(host.control.hasError('required')).toBe(true);
    expect(textContent()).toContain('validation.required');

    entitySelect().selectOption({ id: 3, name: 'Operations' });
    fixture.detectChanges();

    expect(host.control.value).toBe(3);
    expect(host.control.valid).toBe(true);
  });

  it('maps a selected option object to its name for the autocomplete trigger', () => {
    const option = { id: 3, name: 'Operations' };
    expect(entitySelect().displayOption(option)).toBe('Operations');
    expect(entitySelect().displayOption('[object Object]')).toBe('[object Object]');
    expect(entitySelect().displayOption(null)).toBe('');
  });

  it('shows a select caret instead of stacking a placeholder on the value', () => {
    const input = fixture.nativeElement.querySelector('input[matInput]') as HTMLInputElement;
    expect(input.getAttribute('placeholder')).toBeNull();
    expect(fixture.nativeElement.querySelector('.entity-select__chevron')).not.toBeNull();
  });

  it('keeps Enter in an open picker without a highlighted option and leaves composition alone', async () => {
    const input = fixture.nativeElement.querySelector('input[matInput]') as HTMLInputElement;
    const enter = (isComposing = false) => {
      const event = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, isComposing });
      input.dispatchEvent(event);
      return event;
    };

    expect(enter().defaultPrevented).toBe(false);
    input.dispatchEvent(new FocusEvent('focusin'));
    TestBed.tick();
    await Promise.resolve();
    expect(autocompleteTrigger().panelOpen).toBe(true);
    expect(autocompleteTrigger().activeOption).toBeNull();
    expect(enter(true).defaultPrevented).toBe(false);
    expect(enter().defaultPrevented).toBe(true);
    expect(host.control.value).toBeNull();
    expect(autocompleteTrigger().panelOpen).toBe(true);
  });

  it('prevents Enter from submitting while a new search is pending', () => {
    const input = fixture.nativeElement.querySelector('input[matInput]') as HTMLInputElement;
    input.value = 'ops';
    input.dispatchEvent(new Event('input'));
    TestBed.tick();

    expect(entitySelect().loading()).toBe(true);
    const enter = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true });
    input.dispatchEvent(enter);
    expect(enter.defaultPrevented).toBe(true);
    expect(host.control.value).toBeNull();
  });

  it('closes the open panel on outside mousedown while the input keeps focus', async () => {
    const input = fixture.nativeElement.querySelector('input[matInput]') as HTMLInputElement;
    input.dispatchEvent(new FocusEvent('focusin'));
    fixture.detectChanges();
    await Promise.resolve();

    expect(autocompleteTrigger().panelOpen).toBe(true);

    // MatMenu-style chrome: click outside the host without blurring the input.
    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    expect(autocompleteTrigger().panelOpen).toBe(false);
  });

  it('toggles the panel closed from the chevron without selecting an option', async () => {
    const input = fixture.nativeElement.querySelector('input[matInput]') as HTMLInputElement;
    input.dispatchEvent(new FocusEvent('focusin'));
    fixture.detectChanges();
    await Promise.resolve();

    expect(autocompleteTrigger().panelOpen).toBe(true);

    const chevron = fixture.nativeElement.querySelector('.entity-select__chevron') as HTMLElement;
    chevron.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    chevron.click();
    fixture.detectChanges();

    expect(autocompleteTrigger().panelOpen).toBe(false);
    expect(host.control.value).toBeNull();
  });

  it('renders api errors set on the control from outside the component', () => {
    // A 422 arrives after the operator picked a role, so the control holds a value. Without one the
    // required error would fire and win — `fieldError` resolves `required` ahead of `api`.
    host.control.setValue(3);
    setControlApiError(host.control, 'Role is no longer available');
    fixture.detectChanges();

    const input = fixture.nativeElement.querySelector('input[matInput]') as HTMLInputElement;
    const error = fixture.nativeElement.querySelector('.entity-select__error') as HTMLElement;

    expect(textContent()).toContain('Role is no longer available');
    expect(input.getAttribute('aria-describedby')).toBe(error.id);
  });

  /**
   * The output below exists for consumers that must label an id they did not
   * see selected — the filter bar's entity chips (R-101). Everything the id
   * resolution paths emit flows through it, so a URL-restored filter value can
   * carry a display name.
   */
  describe('selectedOptionChange', () => {
    it('clears the selected option once when typing over a selection', () => {
      const input = fixture.nativeElement.querySelector('input[matInput]') as HTMLInputElement;
      const received: (DropdownOption | null)[] = [];
      entitySelect().selectOption({ id: 3, name: 'Operations' });
      entitySelect().selectedOptionChange.subscribe((option) => received.push(option));

      for (const text of ['N', 'New']) {
        input.value = text;
        input.dispatchEvent(new Event('input'));
      }

      expect(host.control.value).toBeNull();
      expect(received).toEqual([null]);
      expect(entitySelect().searchText()).toBe('New');
    });

    it('emits the option when the operator selects one', () => {
      const received: (DropdownOption | null)[] = [];
      entitySelect().selectedOptionChange.subscribe((option) => received.push(option));

      entitySelect().selectOption({ id: 3, name: 'Operations' });

      expect(received).toEqual([{ id: 3, name: 'Operations' }]);
    });

    it('emits the known option when a programmatic id is written', () => {
      const received: (DropdownOption | null)[] = [];
      entitySelect().selectedOptionChange.subscribe((option) => received.push(option));

      entitySelect().writeValue(3); // id 3 is on the currently loaded page

      expect(received).toEqual([{ id: 3, name: 'Catalog Manager' }]);
    });

    it('emits the resolved option once a pending id resolves from the source', () => {
      const received: (DropdownOption | null)[] = [];
      entitySelect().selectedOptionChange.subscribe((option) => received.push(option));

      // 9 is not on the loaded page, so resolving it must go back to the source.
      host.sourceImpl = () =>
        of({
          items: [{ id: 9, name: 'Globex Market' }],
          pagination: { total: 1, per_page: 20, current_page: 1, last_page: 1, from: 1, to: 1 },
        });

      entitySelect().writeValue(9);

      expect(received).toEqual([{ id: 9, name: 'Globex Market' }]);
    });

    it('falls back to the bare id when a stored-value lookup fails', () => {
      host.sourceImpl = () => throwError(() => new Error('temporary lookup failure'));

      entitySelect().writeValue(9);

      expect(entitySelect().searchText()).toBe('#9');
      expect(entitySelect().loading()).toBe(false);
    });

    it('uses a dedicated selected-option resolver without scanning pages', () => {
      const requests = host.requests.length;
      host.source.resolve = vi.fn(() => of({ id: 65, name: 'Egypt' }));
      entitySelect().writeValue(65);
      fixture.detectChanges();

      expect(host.source.resolve).toHaveBeenCalledWith(65);
      expect(host.requests).toHaveLength(requests);
      expect(inputValue()).toBe('Egypt');
    });

    it('looks at one bounded page when no direct resolver is supplied', () => {
      const seen: EntitySelectQuery[] = [];
      host.sourceImpl = (query) => {
        seen.push(query);
        return of({
          items: [{ id: 3, name: 'Catalog Manager' }],
          pagination: {
            total: 250,
            per_page: query.per_page,
            current_page: 1,
            last_page: 3,
            from: 1,
            to: 1,
          },
        });
      };

      entitySelect().writeValue(99999);
      fixture.detectChanges();

      expect(seen).toEqual([{ per_page: 20 }]);
      expect(inputValue()).toBe('#99999');
    });

    it('does not widen when the first page already covers the whole table', () => {
      const seen: EntitySelectQuery[] = [];
      host.sourceImpl = (query) => {
        seen.push(query);
        return of({
          items: [{ id: 3, name: 'Catalog Manager' }],
          pagination: {
            total: 4,
            per_page: query.per_page,
            current_page: 1,
            last_page: 1,
            from: 1,
            to: 4,
          },
        });
      };

      entitySelect().writeValue(77);
      fixture.detectChanges();

      expect(seen).toHaveLength(1);
      expect(inputValue()).toBe('#77');
    });

    it('emits null when a set value is cleared', () => {
      const received: (DropdownOption | null)[] = [];
      entitySelect().selectedOptionChange.subscribe((option) => received.push(option));

      entitySelect().selectOption({ id: 3, name: 'Operations' });
      entitySelect().writeValue(null);

      expect(received).toEqual([{ id: 3, name: 'Operations' }, null]);
    });
  });

  it('uses an input placeholder instead of a floating label in compact mode', () => {
    const entityFixture = TestBed.createComponent(EntitySelectComponent);
    entityFixture.componentRef.setInput('label', 'Role');
    entityFixture.componentRef.setInput('placeholder', 'Search roles');
    entityFixture.componentRef.setInput('source', host.source);
    entityFixture.componentRef.setInput('compact', true);
    entityFixture.detectChanges();

    const input = entityFixture.nativeElement.querySelector('input[matInput]') as HTMLInputElement;
    expect(entityFixture.nativeElement.querySelector('.entity-select--compact')).not.toBeNull();
    expect(entityFixture.nativeElement.querySelector('label.gray-color')).toBeNull();
    expect(entityFixture.nativeElement.querySelector('mat-label')).toBeNull();
    expect(input.getAttribute('placeholder')).toBe('Search roles');
    expect(input.getAttribute('aria-label')).toBe('Role');

    entityFixture.componentInstance.selectOption({ id: 3, name: 'Operations' });
    entityFixture.detectChanges();
    expect(input.getAttribute('placeholder')).toBeNull();
  });

  function entitySelect(): EntitySelectComponent {
    return fixture.debugElement.query(By.directive(EntitySelectComponent)).componentInstance;
  }

  /** The resolved label lands in the input value, not in rendered text. */
  function inputValue(): string {
    return (fixture.nativeElement.querySelector('input[matInput]') as HTMLInputElement).value;
  }

  function autocompleteTrigger(): MatAutocompleteTrigger {
    return fixture.debugElement
      .query(By.directive(MatAutocompleteTrigger))
      .injector.get(MatAutocompleteTrigger);
  }
});

function textContent(): string {
  return document.body.textContent ?? '';
}
