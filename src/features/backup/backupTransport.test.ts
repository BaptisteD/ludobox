import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  browserTransport,
  buildBackupFile,
  deliverBackup,
  forceDownloadTransport,
  type BackupTransport,
} from './backupTransport';

const file = () =>
  new File(['{}'], 'ludobox-sauvegarde-2026-10-29.json', {
    type: 'application/json',
  });

const transport = (over: Partial<BackupTransport>): BackupTransport => ({
  canShare: () => true,
  share: vi.fn(async () => {}),
  download: vi.fn(),
  ...over,
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('deliverBackup', () => {
  it('shares when the browser can share files', async () => {
    const t = transport({});
    expect(await deliverBackup(file(), t)).toBe('shared');
    expect(t.download).not.toHaveBeenCalled();
  });

  it('downloads when files cannot be shared', async () => {
    const t = transport({ canShare: () => false });
    expect(await deliverBackup(file(), t)).toBe('downloaded');
    expect(t.download).toHaveBeenCalledOnce();
    expect(t.share).not.toHaveBeenCalled();
  });

  it('a cancelled share (AbortError) changes nothing', async () => {
    const t = transport({
      share: async () => {
        throw new DOMException('cancel', 'AbortError');
      },
    });
    expect(await deliverBackup(file(), t)).toBe('cancelled');
    expect(t.download).not.toHaveBeenCalled();
  });

  it('any other share failure falls back to download', async () => {
    const t = transport({
      share: async () => {
        throw new DOMException('gesture', 'NotAllowedError');
      },
    });
    expect(await deliverBackup(file(), t)).toBe('downloaded');
    expect(t.download).toHaveBeenCalledOnce();
  });

  it('a non-DOMException share failure falls back to download', async () => {
    const t = transport({
      share: async () => {
        throw new TypeError('unsupported files');
      },
    });
    expect(await deliverBackup(file(), t)).toBe('downloaded');
    expect(t.download).toHaveBeenCalledOnce();
  });
});

describe('buildBackupFile', () => {
  it('names the file by local date and types it as JSON', async () => {
    const built = buildBackupFile(
      { games: [], players: [], plays: [], participations: [] },
      new Date(2026, 9, 29, 23, 30),
    );
    expect(built.name).toBe('ludobox-sauvegarde-2026-10-29.json');
    expect(built.type).toBe('application/json');
    // jsdom's File has no text(): read it through a FileReader.
    const text = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsText(built);
    });
    const parsed = JSON.parse(text);
    expect(parsed.format).toBe('ludobox-backup');
  });
});

describe('browserTransport', () => {
  it('share without canShare (old Safari) means download', () => {
    vi.stubGlobal('navigator', { share: async () => {} });
    expect(browserTransport().canShare(file())).toBe(false);
  });

  it('canShare returning false means download', () => {
    vi.stubGlobal('navigator', {
      share: async () => {},
      canShare: () => false,
    });
    expect(browserTransport().canShare(file())).toBe(false);
  });

  it('canShare without share means download', () => {
    vi.stubGlobal('navigator', { canShare: () => true });
    expect(browserTransport().canShare(file())).toBe(false);
  });

  it('can share when share and canShare({ files }) are supported', () => {
    const canShare = vi.fn(() => true);
    vi.stubGlobal('navigator', { share: async () => {}, canShare });
    const f = file();
    expect(browserTransport().canShare(f)).toBe(true);
    expect(canShare).toHaveBeenCalledWith({ files: [f] });
  });

  it('shares the file through navigator.share', async () => {
    const share = vi.fn(async () => {});
    vi.stubGlobal('navigator', { share, canShare: () => true });
    const f = file();
    await browserTransport().share(f);
    expect(share).toHaveBeenCalledWith({
      files: [f],
      title: 'Sauvegarde Ludobox',
    });
  });

  it('download clicks a temporary link then revokes the object URL later', () => {
    vi.useFakeTimers();
    const createObjectURL = vi.fn(() => 'blob:ludobox');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function (this: HTMLAnchorElement) {
        expect(this.download).toBe('ludobox-sauvegarde-2026-10-29.json');
        expect(this.href).toBe('blob:ludobox');
        expect(document.body.contains(this)).toBe(true);
      });
    browserTransport().download(file());
    expect(click).toHaveBeenCalledOnce();
    expect(document.querySelector('a[download]')).toBeNull();
    // Not on the same tick: the browser still has to read the blob URL.
    expect(revokeObjectURL).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:ludobox');
    vi.useRealTimers();
  });
});

// Garder en dernier : le drapeau de module n'est pas réinitialisable.
describe('forceDownloadTransport', () => {
  it('disables sharing', () => {
    vi.stubGlobal('navigator', { share: async () => {}, canShare: () => true });
    forceDownloadTransport();
    expect(browserTransport().canShare(file())).toBe(false);
  });
});
