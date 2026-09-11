import { personInitials } from './person-initials';

describe('personInitials', () => {
  it('uses the first letter of the first two words', () => {
    expect(personInitials('Platform Super Admin')).toBe('PS');
  });

  it('falls back to a placeholder when the name is empty', () => {
    expect(personInitials('')).toBe('?');
    expect(personInitials(null)).toBe('?');
  });
});
