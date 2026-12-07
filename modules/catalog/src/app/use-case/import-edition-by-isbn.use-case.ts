import { Result, TransactionManager, UseCase } from '@literaclubs/shared';
import { CatalogErrors } from '../../catalog.errors';
import { AuthorRepository } from '../../author';
import { BookCandidate, BookMetadataProvider, Edition, EditionRepository, Isbn } from '../../edition';
import { WorkRepository } from '../../work';
import { ImportedBookDTO } from '../dto';
import { RegisterCandidate } from './register-candidate.use-case';

export interface ImportEditionByIsbnInput {
  isbn: string;
  accountId: string;
}

export type ImportEditionByIsbnOutput = ImportedBookDTO;

/** Brings a book into the catalog by its ISBN: the stored edition if there is one, else the source's. */
export class ImportEditionByIsbn implements UseCase<ImportEditionByIsbnInput, ImportEditionByIsbnOutput> {
  private readonly register: RegisterCandidate;

  constructor(
    private readonly source: BookMetadataProvider,
    works: WorkRepository,
    private readonly editions: EditionRepository,
    authors: AuthorRepository,
    transactions: TransactionManager,
  ) {
    this.register = new RegisterCandidate(works, editions, authors, transactions);
  }

  async execute(input: ImportEditionByIsbnInput): Promise<Result<ImportEditionByIsbnOutput>> {
    const isbn = Isbn.tryCreate(input.isbn);
    if (isbn.isFailure) return Result.fail(isbn.errors!);

    const stored = await this.findStored(isbn.instance);
    if (stored.isFailure) return Result.fail(stored.errors!);
    if (stored.instance) return this.toOutput(stored.instance);

    const candidate = await this.readSource(isbn.instance);
    if (candidate.isFailure) return Result.fail(candidate.errors!);
    return this.register.execute({ candidate: candidate.instance, accountId: input.accountId });
  }

  private findStored(isbn: Isbn): Promise<Result<Edition | null>> {
    return this.editions.findByIsbn13(isbn.isbn13);
  }

  private async readSource(isbn: Isbn): Promise<Result<BookCandidate>> {
    const found = await this.source.findByIsbn(isbn);
    if (found.isFailure) return Result.fail(CatalogErrors.CATALOG_SOURCE_UNAVAILABLE);
    if (found.instance === null) return Result.fail(CatalogErrors.ISBN_NOT_FOUND);
    return Result.ok(found.instance);
  }

  private toOutput(edition: Edition): Result<ImportEditionByIsbnOutput> {
    return Result.ok({ workId: edition.workId, editionId: edition.id, created: false });
  }
}
