import { Result } from '@literaclubs/shared';
import type { DisplayedShelf } from '../../library-item';
import type { LibraryBooksRowsDTO } from '../dto/library-books.dto';

/** Input filter for reading a paginated slice of a member's library books. */
export type FindLibraryBooksFilter = {
  accountId: string;
  shelf?: DisplayedShelf;
  year?: number;
  page: number;
  pageSize: number;
};

/** Reads a paginated slice of a member's library books (or yearly finished readings) from library tables. */
export interface FindLibraryBooksQuery {
  execute(filter: FindLibraryBooksFilter): Promise<Result<LibraryBooksRowsDTO>>;
}
