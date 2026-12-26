import { ApiResponseMessageStore } from './api-response-message-store';

describe('ApiResponseMessageStore', () => {
  it('ignores malformed status values without breaking a successful mutation', () => {
    const messages = new ApiResponseMessageStore();
    for (const value of [201, true, ['saved'], { message: 'saved' }, '', null, undefined]) {
      messages.remember(value);
      expect(messages.consume('Done')).toBe('Done');
    }
    messages.remember('  Saved  ');
    expect(messages.consume('Done')).toBe('Saved');
    expect(messages.consume('Done')).toBe('Done');
  });
});
