import { Result, TransactionManager, UseCase } from '@literaclubs/shared';
import { CatalogErrors } from '../../catalog.errors';
import { EXTERNAL_ID_MAX_LENGTH } from '../../catalog.constant';
import { AuthorRepository } from '../../author';
import { BookCandidate, BookMetadataProvider, Edition, EditionRepository } from '../../edition';
import { ExternalProvider, ExternalRef } from '../../record';
import { WorkRepository } from '../../work';
import { ImportedBookDTO } from '../dto';
import { RegisterCandidate } from './register-candidate.use-case';

export interface ImportCandidateInput {
  provider: string;
  externalId: string;
  accountId: string;
}

export type ImportCandidateOutput = ImportedBookDTO;

/** Imports one search result: the client names it, but the book is always re-read from its source. */
export class ImportCandidate implements UseCase<ImportCandidateInput, ImportCandidateOutput> {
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

  async execute(input: ImportCandidateInput): Promise<Result<ImportCandidateOutput>> {
    const ref = this.parseRef(input);
    if (ref.isFailure) return Result.fail(ref.errors!);

    const stored = await this.editions.findBySource(ref.instance);
    if (stored.isFailure) return Result.fail(stored.errors!);
    if (stored.instance) return this.toOutput(stored.instance);

    const candidate = await this.readSource(ref.instance);
    if (candidate.isFailure) return Result.fail(candidate.errors!);
    return this.register.execute({ candidate: candidate.instance, accountId: input.accountId });
  }

  private parseRef(input: ImportCandidateInput): Result<ExternalRef> {
    const provider = Object.values(ExternalProvider).find((item) => item === input.provider);
    if (provider === undefined) return Result.fail(CatalogErrors.EXTERNAL_PROVIDER_INVALID);
    const externalId = typeof input.externalId === 'string' ? input.externalId.trim() : '';
    if (externalId === '' || externalId.length > EXTERNAL_ID_MAX_LENGTH) {
      return Result.fail(CatalogErrors.EXTERNAL_ID_INVALID);
    }
    return Result.ok({ provider, externalId });
  }

  private async readSource(ref: ExternalRef): Promise<Result<BookCandidate>> {
    const found = await this.source.findByExternalId(ref);
    if (found.isFailure) return Result.fail(CatalogErrors.CATALOG_SOURCE_UNAVAILABLE);
    if (found.instance === null) return Result.fail(CatalogErrors.EXTERNAL_BOOK_NOT_FOUND);
    return Result.ok(found.instance);
  }

  private toOutput(edition: Edition): Result<ImportCandidateOutput> {
    return Result.ok({ workId: edition.workId, editionId: edition.id, created: false });
  }
}
