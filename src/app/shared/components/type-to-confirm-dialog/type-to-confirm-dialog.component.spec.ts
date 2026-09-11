import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { provideTranslateStub } from '../../../../testing/translate.stub';
import { TypeToConfirmDialogComponent } from './type-to-confirm-dialog.component';

describe('TypeToConfirmDialogComponent', () => {
  let fixture: ComponentFixture<TypeToConfirmDialogComponent>;
  let close: ReturnType<typeof vi.fn>;
  const data = {
    title: 'tenants.delete.title',
    prompt: 'tenants.delete.prompt',
    expectedValue: 'Acme 7',
    confirmLabel: 'tenants.actions.delete',
  };

  beforeEach(async () => {
    close = vi.fn();
    await TestBed.configureTestingModule({
      imports: [TypeToConfirmDialogComponent],
      providers: [
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: { close } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(TypeToConfirmDialogComponent);
    fixture.detectChanges();
  });

  it('keeps the confirm button disabled while nothing is typed', () => {
    expect(confirmButton()?.disabled).toBe(true);
  });

  it('keeps the confirm button disabled on a near-match with a trailing space', () => {
    typeValue('Acme 7 ');
    fixture.detectChanges();

    expect(confirmButton()?.disabled).toBe(true);
  });

  it('keeps the confirm button disabled on a case-mismatched near-match', () => {
    typeValue('acme 7');
    fixture.detectChanges();

    expect(confirmButton()?.disabled).toBe(true);
  });

  it('enables the confirm button only on an exact match', () => {
    typeValue('Acme 7');
    fixture.detectChanges();

    expect(confirmButton()?.disabled).toBe(false);
  });

  it('does not dispatch the confirm action from a disabled button', () => {
    typeValue('Acme 7 ');
    fixture.detectChanges();
    confirmButton()?.click();

    expect(close).not.toHaveBeenCalled();
  });

  it('dispatches the confirm action on an exact match', () => {
    typeValue('Acme 7');
    fixture.detectChanges();
    confirmButton()?.click();

    expect(close).toHaveBeenCalledWith(true);
  });

  it('dispatches the cancel action without requiring a match', () => {
    cancelButton()?.click();

    expect(close).toHaveBeenCalledWith(false);
  });

  function typeValue(value: string): void {
    fixture.componentInstance.typed.set(value);
  }

  function buttonByText(fragment: string): HTMLButtonElement | null {
    const buttons = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'),
    );
    return buttons.find((button) => button.textContent?.includes(fragment)) ?? null;
  }

  function confirmButton(): HTMLButtonElement | null {
    return buttonByText('tenants.actions.delete');
  }

  function cancelButton(): HTMLButtonElement | null {
    return buttonByText('dialog.cancel');
  }
});
