import { describe, expect, it, vi } from 'vitest';
import { requestPersistentStorage } from './persistentStorage';

describe('requestPersistentStorage', () => {
  it('asks the storage manager once and returns its answer', async () => {
    const persist = vi.fn(async () => true);
    expect(await requestPersistentStorage({ persist })).toBe(true);
    expect(persist).toHaveBeenCalledOnce();
  });

  it('is silent when the API is missing or throws', async () => {
    expect(await requestPersistentStorage(undefined)).toBe(false);
    expect(
      await requestPersistentStorage({
        persist: async () => {
          throw new Error('no');
        },
      }),
    ).toBe(false);
  });
});
