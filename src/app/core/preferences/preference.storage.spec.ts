import { TestBed } from '@angular/core/testing';

import { PreferenceStorage } from './preference.storage';

describe('PreferenceStorage', () => {
  let storage: PreferenceStorage;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    storage = TestBed.inject(PreferenceStorage);
  });

  it('stores values under the ui namespace and survives independently', () => {
    storage.write('language', 'ar');

    expect(localStorage.getItem('ui.language')).toBe('"ar"');
    expect(storage.read('language', 'en')).toBe('ar');
  });
});
