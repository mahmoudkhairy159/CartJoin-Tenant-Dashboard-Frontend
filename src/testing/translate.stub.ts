import { Provider } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';

/**
 * Minimal `TranslateService` double. Returns the key itself so assertions can
 * match on translation keys rather than on copy, which would otherwise break
 * every time the wording changes.
 */
export function provideTranslateStub(): Provider {
  return {
    provide: TranslateService,
    useValue: {
      addLangs: () => undefined,
      setFallbackLang: () => of({}),
      use: () => of({}),
      get: (key: string) => of(key),
      stream: (key: string) => of(key),
      instant: (key: string) => key,
      translate: (key: string) => () => key,
      onLangChange: of({}),
      onTranslationChange: of({}),
      onDefaultLangChange: of({}),
      onTranslationRefresh: of(undefined),
      currentLang: 'en',
    },
  };
}
