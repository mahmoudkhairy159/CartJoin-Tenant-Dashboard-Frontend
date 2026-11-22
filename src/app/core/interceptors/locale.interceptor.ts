import { HttpInterceptorFn } from '@angular/common/http';
import { Injector, inject, runInInjectionContext } from '@angular/core';

import { I18nService } from '@core/i18n/i18n.service';
import { isApiRequest } from './api-request';

export const localeInterceptor: HttpInterceptorFn = (request, next) => {
  if (!isApiRequest(request)) {
    return next(request);
  }

  // Resolved lazily. `I18nService`'s own constructor kicks off the translation
  // catalogue fetch, so an eager `inject()` here re-enters a half-built service.
  const injector = inject(Injector);
  const language = runInInjectionContext(injector, () => inject(I18nService).language());

  return next(request.headers.has('Accept-Language')
    ? request
    : request.clone({ setHeaders: { 'Accept-Language': language } }));
};
