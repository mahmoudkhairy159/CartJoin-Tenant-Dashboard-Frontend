import { Injectable, effect, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';

import { I18nService } from './i18n.service';

const APP_TITLE_KEY = 'app.title';

/**
 * Routes carry their heading as a translation key in `data.title`. Without a
 * strategy that consumes it the document title stays on the scaffold default,
 * which breaks tab identification and screen-reader page announcements.
 */
@Injectable({ providedIn: 'root' })
export class TranslatedTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly i18n = inject(I18nService);
  private lastSnapshot: RouterStateSnapshot | null = null;

  constructor() {
    super();

    // The router only calls updateTitle on navigation, so switching language
    // mid-page would otherwise leave the tab on the previous language.
    effect(() => {
      // Depends on the catalogue version, not just the language: `instant()`
      // returns the bare key until the new catalogue has finished loading.
      this.i18n.catalogueVersion();
      if (this.lastSnapshot) {
        this.apply(this.lastSnapshot);
      }
    });
  }

  override updateTitle(snapshot: RouterStateSnapshot): void {
    this.lastSnapshot = snapshot;
    this.apply(snapshot);
  }

  private apply(snapshot: RouterStateSnapshot): void {
    const appTitle = this.i18n.instant(APP_TITLE_KEY);
    const key = this.resolveKey(snapshot);
    this.title.setTitle(key ? `${this.i18n.instant(key)} · ${appTitle}` : appTitle);
  }

  private resolveKey(snapshot: RouterStateSnapshot): string | undefined {
    const built = this.buildTitle(snapshot);
    if (typeof built === 'string' && built.length > 0) {
      return built;
    }

    let route = snapshot.root;
    let key: string | undefined;
    while (route) {
      const value = route.data['title'];
      if (typeof value === 'string') {
        key = value;
      }
      if (!route.firstChild) {
        break;
      }
      route = route.firstChild;
    }

    return key;
  }
}
