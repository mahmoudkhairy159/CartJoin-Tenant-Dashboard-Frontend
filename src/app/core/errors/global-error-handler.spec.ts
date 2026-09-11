import { TestBed } from '@angular/core/testing';

import { ToastService } from '@core/notifications/toast.service';
import { GlobalErrorHandler } from './global-error-handler';

describe('GlobalErrorHandler', () => {
  const toast = { error: vi.fn() };
  let handler: GlobalErrorHandler;

  beforeEach(() => {
    toast.error.mockReset();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    TestBed.configureTestingModule({
      providers: [GlobalErrorHandler, { provide: ToastService, useValue: toast }],
    });
    handler = TestBed.inject(GlobalErrorHandler);
  });

  afterEach(() => vi.restoreAllMocks());

  it('logs unknown runtime errors without showing a misleading generic toast', () => {
    const error = new Error('Resize observer completed with undelivered notifications.');

    handler.handleError(error);

    expect(console.error).toHaveBeenCalledWith(error);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('still surfaces an unhandled API error using its server-authored message', () => {
    handler.handleError({ statusCode: 503, message: 'Service temporarily unavailable.' });

    expect(toast.error).toHaveBeenCalledWith('Service temporarily unavailable.');
  });
});
