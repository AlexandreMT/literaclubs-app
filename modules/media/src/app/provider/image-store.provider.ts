import type { Result } from '@literaclubs/shared';
import type { StoredImageDTO } from '../dto';
import type { RemoveImageInput, StoreImageInput } from '../use-case';

// Public contract other modules (club) depend on; the backend implements it with StoreImage and RemoveImage.
export interface ImageStoreProvider {
  store(input: StoreImageInput): Promise<Result<StoredImageDTO>>;
  remove(input: RemoveImageInput): Promise<Result<void>>;
}
