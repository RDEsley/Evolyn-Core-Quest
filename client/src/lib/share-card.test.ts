import { afterEach, describe, expect, it, vi } from 'vitest';
import { shareOrDownloadImage } from './share-card';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('shareOrDownloadImage', () => {
  it('shares a PNG file when Web Share supports files', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', {
      share,
      canShare: vi.fn().mockReturnValue(true),
    });

    await shareOrDownloadImage(new Blob(['png']), 'planta.png', 'Minha planta');

    expect(share).toHaveBeenCalledOnce();
    const payload = share.mock.calls[0]?.[0] as ShareData;
    expect(payload.files?.[0]).toMatchObject({ name: 'planta.png', type: 'image/png' });
    expect(payload.text).toBe('Minha planta');
  });

  it('downloads the PNG when file sharing is unavailable', async () => {
    vi.stubGlobal('navigator', { canShare: vi.fn().mockReturnValue(false) });
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test-image');
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

    await shareOrDownloadImage(new Blob(['png']), 'planta.png');

    expect(click).toHaveBeenCalledOnce();
    expect(revoke).toHaveBeenCalledWith('blob:test-image');
  });
});
