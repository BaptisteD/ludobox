/**
 * Asks the browser to make this origin's storage persistent, so iOS is less
 * likely to evict IndexedDB under storage pressure. Never throws: a missing
 * API or a refusal just resolves to `false`.
 */
export async function requestPersistentStorage(
  storage: Pick<StorageManager, 'persist'> | undefined = globalThis.navigator
    ?.storage,
): Promise<boolean> {
  try {
    return storage ? await storage.persist() : false;
  } catch {
    return false;
  }
}
