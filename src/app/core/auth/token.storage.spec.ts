import { TestBed } from '@angular/core/testing';

import { TokenStorage } from './token.storage';

describe('TokenStorage', () => {
  let storage: TokenStorage;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    storage = TestBed.inject(TokenStorage);
  });

  it('is the credential storage touchpoint', () => {
    const credential = { token: 'abc', expiresAt: 123, refreshableUntil: 123 };
    storage.write(credential);

    expect(storage.read()).toEqual(credential);

    storage.clear();
    expect(storage.read()).toBeNull();
  });
});
