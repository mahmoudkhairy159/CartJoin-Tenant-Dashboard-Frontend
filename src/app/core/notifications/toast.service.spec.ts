import { LiveAnnouncer } from '@angular/cdk/a11y';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';

import { provideTranslateStub } from '../../../testing/translate.stub';
import { ApiResponseMessageStore } from './api-response-message-store';
import { ToastComponent } from './toast.component';
import { ToastService } from './toast.service';

describe('ToastService', () => {
  const snackBar = { openFromComponent: vi.fn() };
  const announcer = { announce: vi.fn().mockResolvedValue(undefined) };
  const apiMessages = { consume: vi.fn((fallback: string) => fallback) };

  beforeEach(() => {
    snackBar.openFromComponent.mockClear();
    announcer.announce.mockClear();
    apiMessages.consume.mockClear();
    apiMessages.consume.mockImplementation((fallback: string) => fallback);
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        ToastService,
        provideTranslateStub(),
        { provide: MatSnackBar, useValue: snackBar },
        { provide: LiveAnnouncer, useValue: announcer },
        { provide: ApiResponseMessageStore, useValue: apiMessages },
      ],
    });
  });

  it('opens a snackbar with a translated action and announces politely', () => {
    TestBed.inject(ToastService).success('Saved');

    expect(snackBar.openFromComponent).toHaveBeenCalledWith(
      ToastComponent,
      expect.objectContaining({
        data: {
          kind: 'success',
          message: 'Saved',
        },
        panelClass: ['app-toast-shell', 'app-toast-shell-success'],
        direction: 'ltr',
        horizontalPosition: 'end',
        verticalPosition: 'bottom',
      }),
    );
    expect(announcer.announce).toHaveBeenCalledWith('Saved', 'polite');
  });

  it('prefers the latest backend success message over a fallback key', () => {
    apiMessages.consume.mockReturnValue('FAQ updated.');

    TestBed.inject(ToastService).success('faqs.form.updated');

    expect(snackBar.openFromComponent).toHaveBeenCalledWith(
      ToastComponent,
      expect.objectContaining({
        data: expect.objectContaining({ message: 'FAQ updated.' }),
      }),
    );
  });

  it('announces errors assertively so they are not missed', () => {
    TestBed.inject(ToastService).error('Boom');

    expect(announcer.announce).toHaveBeenCalledWith('Boom', 'assertive');
  });

  it('keeps errors on screen until dismissed while success toasts time out', () => {
    const service = TestBed.inject(ToastService);
    service.error('Boom');
    service.success('Saved');

    const [errorCall, successCall] = snackBar.openFromComponent.mock.calls;
    expect(errorCall?.[1].duration).toBeUndefined();
    expect(successCall?.[1].duration).toBe(5000);
  });
});
