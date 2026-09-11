import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatAutocompleteTrigger } from '@angular/material/autocomplete';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { By } from '@angular/platform-browser';
import { Observable, of, throwError } from 'rxjs';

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
    />
  `,
})
class EntitySelectHostComponent {
  readonly control = new FormControl<number | null>(null, Validators.required);
  readonly requests: EntitySelectQuery[] = [];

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

  it('loads options from the provided list-dropdown source with per_page=100', () => {
    expect(host.requests).toEqual([{ per_page: 100 }]);
    expect(entitySelect().options()).toEqual([{ id: 3, name: 'Catalog Manager' }]);
  });

  it('passes search to the source instead of filtering client-side', () => {
    const input = fixture.nativeElement.querySelector('input[matInput]') as HTMLInputElement;

    input.value = 'ops';
    input.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(300);
    fixture.detectChanges();

    expect(host.requests).toContainEqual({ search: 'ops', per_page: 100 });
    expect(entitySelect().options()).toEqual([{ id: 3, name: 'Operations' }]);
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
          pagination: { total: 1, per_page: 100, current_page: 1, last_page: 1, from: 1, to: 1 },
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

    it('widens the request once when a stored id sits past the first page', () => {
      // Regression: a country picker holding Egypt (id 65) against a ~250-row
      // table rendered a bare `#65`, because the id was simply not in the
      // first hundred rows and the component gave up after one request.
      const seen: EntitySelectQuery[] = [];
      host.sourceImpl = (query) => {
        seen.push(query);
        const found = query.per_page > 100;
        return of({
          items: found ? [{ id: 65, name: 'Egypt' }] : [{ id: 3, name: 'Catalog Manager' }],
          pagination: {
            total: 250,
            per_page: query.per_page,
            current_page: 1,
            last_page: found ? 1 : 3,
            from: 1,
            to: 1,
          },
        });
      };

      entitySelect().writeValue(65);
      fixture.detectChanges();

      expect(seen.map((query) => query.per_page)).toEqual([100, 250]);
      expect(inputValue()).toBe('Egypt');
    });

    it('stops at one widened attempt and shows the raw id when it still misses', () => {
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

      // Two calls, never a third — an unresolvable id must not loop.
      expect(seen).toHaveLength(2);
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
