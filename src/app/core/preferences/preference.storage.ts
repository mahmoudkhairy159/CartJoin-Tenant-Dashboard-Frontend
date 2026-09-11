import { Injectable } from '@angular/core';

const UI_PREFIX = 'ui.';

@Injectable({ providedIn: 'root' })
export class PreferenceStorage {
  read<TValue>(key: string, fallback: TValue): TValue {
    const raw = this.storage?.getItem(this.toKey(key));
    if (raw === null || raw === undefined) {
      return fallback;
    }

    try {
      return JSON.parse(raw) as TValue;
    } catch {
      this.remove(key);
      return fallback;
    }
  }

  write<TValue>(key: string, value: TValue): void {
    this.storage?.setItem(this.toKey(key), JSON.stringify(value));
  }

  remove(key: string): void {
    this.storage?.removeItem(this.toKey(key));
  }

  private toKey(key: string): string {
    return key.startsWith(UI_PREFIX) ? key : `${UI_PREFIX}${key}`;
  }

  private get storage(): Storage | null {
    return typeof localStorage === 'undefined' ? null : localStorage;
  }
}
