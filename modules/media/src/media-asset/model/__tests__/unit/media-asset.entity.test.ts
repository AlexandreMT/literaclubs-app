import { MediaAsset, MediaAssetProps } from '../../media-asset.entity';
import { MediaAssetStatus } from '../../media-asset-status.enum';
import { MediaAccess } from '../../media-access.enum';

describe('MediaAsset', () => {
  const ownerId = '22222222-2222-4222-8222-222222222222';
  const valid: MediaAssetProps = {
    ownerId,
    storageKey: 'club-covers/abc.webp',
    mimeType: 'image/webp',
    byteSize: 1000,
    width: 1600,
    height: 900,
    access: MediaAccess.Public,
    status: MediaAssetStatus.Ready,
    removedAt: null,
  };

  test('accepts valid props', () => {
    const result = MediaAsset.tryCreate(valid);
    expect(result.isFailure).toBe(false);
    expect(result.instance.status).toBe('ready');
    expect(result.instance.isOwnedBy(ownerId)).toBe(true);
    expect(result.instance.isOwnedBy('33333333-3333-4333-8333-333333333333')).toBe(false);
  });

  test.each([
    ['byteSize 0', { byteSize: 0 }],
    ['byteSize negative', { byteSize: -5 }],
    ['fractional width', { width: 10.5 }],
    ['zero height', { height: 0 }],
    ['empty storageKey', { storageKey: '' }],
    ['invalid owner id', { ownerId: 'nope' }],
    ['width null with a height', { width: null, height: 10 }],
    ['height null with a width', { width: 10, height: null }],
    ['unknown access', { access: 'secret' as unknown as MediaAccess }],
  ])('%s fails with MEDIA_ASSET_INVALID', (_name, patch) =>
    expect(MediaAsset.tryCreate({ ...valid, ...patch }).errors).toEqual(['MEDIA_ASSET_INVALID']),
  );

  test('a private asset without dimensions is valid', () => {
    const result = MediaAsset.tryCreate({ ...valid, access: MediaAccess.Private, width: null, height: null });
    expect(result.isFailure).toBe(false);
    expect(result.instance.isPrivate).toBe(true);
    expect(result.instance.width).toBeNull();
  });

  test('remove marks the asset removed at the given instant', () => {
    const now = new Date('2026-01-01T10:00:00Z');
    const removed = MediaAsset.create(valid).remove(now);
    expect(removed.isFailure).toBe(false);
    expect(removed.instance.status).toBe(MediaAssetStatus.Removed);
    expect(removed.instance.removedAt).toEqual(now);
  });

  test('a second remove keeps the first removedAt', () => {
    const first = new Date('2026-01-01T10:00:00Z');
    const once = MediaAsset.create(valid).remove(first).instance;
    const twice = once.remove(new Date('2026-02-01T10:00:00Z'));
    expect(twice.instance.removedAt).toEqual(first);
    expect(twice.instance).toBe(once);
  });
});
