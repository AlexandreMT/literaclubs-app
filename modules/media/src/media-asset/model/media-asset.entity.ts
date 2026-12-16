import { Entity, EntityProps, Id, Result } from '@literaclubs/shared';
import { MediaErrors } from '../../media.errors';
import { MediaAccess } from './media-access.enum';
import { MediaAssetStatus } from './media-asset-status.enum';

export interface MediaAssetProps extends EntityProps {
  ownerId: string;
  storageKey: string;
  mimeType: string;
  byteSize: number;
  /** Both `null` (a document) or both positive integers (an image). */
  width: number | null;
  height: number | null;
  access: MediaAccess;
  status: MediaAssetStatus;
  removedAt: Date | null;
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

function hasValidDimensions(width: unknown, height: unknown): boolean {
  if (width === null && height === null) return true;
  return isPositiveInteger(width) && isPositiveInteger(height);
}

function isNonBlank(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

/** A stored file's metadata (image or document); the bytes live in file storage under `storageKey`. */
export class MediaAsset extends Entity<MediaAsset, MediaAssetProps> {
  private constructor(props: MediaAssetProps) {
    super(props);
  }

  static create(props: MediaAssetProps): MediaAsset {
    const result = MediaAsset.tryCreate(props);
    result.validator.throwsIfFailed();
    return result.instance;
  }

  static tryCreate(props: MediaAssetProps): Result<MediaAsset> {
    const id = Id.tryCreate(props.id);
    const ownerId = Id.tryCreate(props.ownerId);
    if (id.isFailure || ownerId.isFailure) return Result.fail(MediaErrors.MEDIA_ASSET_INVALID);

    const valid =
      isNonBlank(props.storageKey) &&
      isNonBlank(props.mimeType) &&
      isPositiveInteger(props.byteSize) &&
      hasValidDimensions(props.width, props.height) &&
      Object.values(MediaAccess).includes(props.access) &&
      Object.values(MediaAssetStatus).includes(props.status) &&
      (props.removedAt === null || props.removedAt instanceof Date);
    if (!valid) return Result.fail(MediaErrors.MEDIA_ASSET_INVALID);

    return Result.ok(new MediaAsset({ ...props, id: id.instance.value, ownerId: ownerId.instance.value }));
  }

  get ownerId(): string {
    return this.props.ownerId;
  }

  get storageKey(): string {
    return this.props.storageKey;
  }

  get mimeType(): string {
    return this.props.mimeType;
  }

  get byteSize(): number {
    return this.props.byteSize;
  }

  get width(): number | null {
    return this.props.width;
  }

  get height(): number | null {
    return this.props.height;
  }

  get access(): MediaAccess {
    return this.props.access;
  }

  get isPrivate(): boolean {
    return this.props.access === MediaAccess.Private;
  }

  get status(): MediaAssetStatus {
    return this.props.status;
  }

  get removedAt(): Date | null {
    return this.props.removedAt;
  }

  get isRemoved(): boolean {
    return this.props.status === MediaAssetStatus.Removed;
  }

  isOwnedBy(accountId: string): boolean {
    return this.props.ownerId === accountId?.trim().toLowerCase();
  }

  /** Marks the asset removed; removing it again keeps the first removal. */
  remove(now: Date): Result<MediaAsset> {
    if (this.isRemoved) return Result.ok(this);
    return this.cloneWith({ status: MediaAssetStatus.Removed, removedAt: now, updatedAt: now });
  }
}
