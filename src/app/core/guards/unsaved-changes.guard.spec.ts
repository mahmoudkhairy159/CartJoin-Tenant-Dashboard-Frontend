import { TestBed } from '@angular/core/testing';
import { EnvironmentInjector, runInInjectionContext } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Observable, of } from 'rxjs';

import { unsavedChangesGuard } from './unsaved-changes.guard';

describe('unsavedChangesGuard', () => {
  const dialog = { open: vi.fn() };

  const run = (hasUnsavedChanges: boolean): boolean | Observable<boolean> =>
    runInInjectionContext(TestBed.inject(EnvironmentInjector), () =>
      unsavedChangesGuard(
        { hasUnsavedChanges: () => hasUnsavedChanges },
        {} as never,
        {} as never,
        {} as never,
      ),
    ) as boolean | Observable<boolean>;

  beforeEach(() => {
    dialog.open.mockReset();
    TestBed.configureTestingModule({
      providers: [{ provide: MatDialog, useValue: dialog }],
    });
  });

  it('leaves a clean component without prompting', () => {
    expect(run(false)).toBe(true);
    expect(dialog.open).not.toHaveBeenCalled();
  });

  it('confirms through a translatable dialog rather than window.confirm', () => {
    const confirmSpy = vi.spyOn(window, 'confirm');
    dialog.open.mockReturnValue({ afterClosed: () => of(true) });

    let result: boolean | undefined;
    (run(true) as Observable<boolean>).subscribe((value) => (result = value));

    expect(result).toBe(true);
    expect(confirmSpy).not.toHaveBeenCalled();
    confirmSpy.mockRestore();
  });

  it('keeps the administrator on the page when the dialog is dismissed', () => {
    dialog.open.mockReturnValue({ afterClosed: () => of(undefined) });

    let result: boolean | undefined;
    (run(true) as Observable<boolean>).subscribe((value) => (result = value));

    expect(result).toBe(false);
  });
});
