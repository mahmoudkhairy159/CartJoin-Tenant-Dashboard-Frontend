import { TestBed } from '@angular/core/testing';
import { EnvironmentInjector, runInInjectionContext } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Observable, firstValueFrom, of } from 'rxjs';

import { ToastService } from '@core/notifications/toast.service';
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

  it('confirms through a translatable dialog rather than window.confirm', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm');
    dialog.open.mockReturnValue({ afterClosed: () => of(true) });

    const result = await firstValueFrom(run(true) as Observable<boolean>);

    expect(result).toBe(true);
    expect(confirmSpy).not.toHaveBeenCalled();
    confirmSpy.mockRestore();
  });

  it('blocks navigation and reports a failure when the dialog cannot open', async () => {
    const toast = { error: vi.fn() };
    TestBed.overrideProvider(ToastService, { useValue: toast });
    dialog.open.mockImplementationOnce(() => {
      throw new Error('Dialog unavailable');
    });

    expect(await firstValueFrom(run(true) as Observable<boolean>)).toBe(false);
    expect(toast.error).toHaveBeenCalledWith('errors.offline');
  });

  it('keeps the administrator on the page when the dialog is dismissed', async () => {
    dialog.open.mockReturnValue({ afterClosed: () => of(undefined) });

    const result = await firstValueFrom(run(true) as Observable<boolean>);

    expect(result).toBe(false);
  });
});
