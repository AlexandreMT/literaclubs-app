import { Result } from '@literaclubs/shared';
import type { LibraryShelvesRowsDTO } from '../dto/library-shelves.dto';

/** Reads a member's shelves, counts, and yearly finished count from library tables. */
export interface FindLibraryShelvesQuery {
  execute(accountId: string, year: number): Promise<Result<LibraryShelvesRowsDTO>>;
}
