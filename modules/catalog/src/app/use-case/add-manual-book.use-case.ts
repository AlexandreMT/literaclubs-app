import { Id, Result, TransactionManager, UseCase } from '@literaclubs/shared';
import { CatalogErrors } from '../../catalog.errors';
import { Author, AuthorRepository } from '../../author';
import { Edition, EditionFormat, EditionRepository, Isbn } from '../../edition';
import { CatalogFields, CatalogTextNormalizer, ReviewStatus, SourceProvider } from '../../record';
import { Work, WorkRepository } from '../../work';
import { ImportedBookDTO } from '../dto';

export interface AddManualBookInput {
  title: string;
  authors: string[];
  pageCount?: number;
  isbn?: string;
  accountId: string;
}

export type AddManualBookOutput = ImportedBookDTO;

type ManualBookPlan = { newAuthors: Author[]; work: Work; edition: Edition };

/** The value inside a Result, or a throw that rolls the transaction back (and that Result.tryAsync turns back). */
const unwrap = <T>(result: Result<T>): T => {
  result.validator.throwsIfFailed();
  return result.instance;
};

/** Registers a book the sources do not have: a new work and edition, with no matching against the catalog. */
export class AddManualBook implements UseCase<AddManualBookInput, AddManualBookOutput> {
  constructor(
    private readonly works: WorkRepository,
    private readonly editions: EditionRepository,
    private readonly authors: AuthorRepository,
    private readonly transactions: TransactionManager,
  ) {}

  async execute(input: AddManualBookInput): Promise<Result<AddManualBookOutput>> {
    const isbn = this.parseIsbn(input.isbn);
    if (isbn.isFailure) return Result.fail(isbn.errors!);

    const stored = await this.findStored(isbn.instance);
    if (stored.isFailure) return Result.fail(stored.errors!);
    if (stored.instance) return this.toOutput(stored.instance, false);

    const plan = await this.plan(input, isbn.instance);
    if (plan.isFailure) return Result.fail(plan.errors!);

    const persisted = await this.persist(plan.instance);
    if (persisted.isFailure) return this.recoverFromRace(persisted, plan.instance.edition);
    return this.toOutput(plan.instance.edition, true);
  }

  private parseIsbn(raw?: string): Result<Isbn | null> {
    return CatalogFields.optional(raw, Isbn.tryCreate);
  }

  private async findStored(isbn: Isbn | null): Promise<Result<Edition | null>> {
    return isbn === null ? Result.ok(null) : this.editions.findByIsbn13(isbn.isbn13);
  }

  private async plan(input: AddManualBookInput, isbn: Isbn | null): Promise<Result<ManualBookPlan>> {
    const workId = Id.createUUID();
    const editionId = Id.createUUID();
    const people = await this.resolveAuthors(Array.isArray(input.authors) ? input.authors : []);
    if (people.isFailure) return Result.fail(people.errors!);

    const work = Work.tryCreate({
      id: workId,
      title: input.title,
      authorIds: people.instance.all.map((author) => author.id),
      defaultEditionId: editionId,
      externalRefs: [],
      reviewStatus: ReviewStatus.UNREVIEWED,
      source: { provider: SourceProvider.MANUAL },
      createdBy: input.accountId,
    });
    if (work.isFailure) return Result.fail(work.errors!);
    const edition = Edition.tryCreate({
      id: editionId,
      workId,
      title: work.instance.title,
      isbn13: isbn?.isbn13,
      pageCount: input.pageCount,
      format: EditionFormat.PHYSICAL,
      reviewStatus: ReviewStatus.UNREVIEWED,
      source: { provider: SourceProvider.MANUAL },
      createdBy: input.accountId,
    });
    if (edition.isFailure) return Result.fail(edition.errors!);
    return Result.ok({ newAuthors: people.instance.created, work: work.instance, edition: edition.instance });
  }

  // The stored author with the same normalized name, else a new one; a name listed twice counts once.
  private async resolveAuthors(names: string[]): Promise<Result<{ all: Author[]; created: Author[] }>> {
    const keys = names.map((name) => CatalogTextNormalizer.personName(String(name)));
    const found = await this.authors.findByNormalizedNames(keys);
    if (found.isFailure) return Result.fail(found.errors!);

    const created: Author[] = [];
    const all: Author[] = [];
    const seen = new Set<string>();
    for (const [index, name] of names.entries()) {
      const key = keys[index]!;
      if (key !== '' && seen.has(key)) continue;
      seen.add(key);
      const stored = found.instance.find((author) => author.normalizedName === key);
      const author = stored
        ? Result.ok(stored)
        : Author.tryCreate({ id: Id.createUUID(), name, source: { provider: SourceProvider.MANUAL } });
      if (author.isFailure) return Result.fail(author.errors!);
      if (!stored) created.push(author.instance);
      all.push(author.instance);
    }
    return Result.ok({ all, created });
  }

  // Checks are done; a failed write throws so the transaction rolls back, and tryAsync turns it into a failure.
  private persist(plan: ManualBookPlan): Promise<Result<void>> {
    return Result.tryAsync(() =>
      this.transactions.runInTransaction(async (tx) => {
        for (const author of plan.newAuthors) unwrap(await this.authors.create(author, tx));
        unwrap(await this.works.create(plan.work, tx));
        unwrap(await this.editions.create(plan.edition, tx));
      }),
    );
  }

  // A concurrent request took the ISBN-13 first: answer the edition it stored.
  private async recoverFromRace(failure: Result<void>, edition: Edition): Promise<Result<AddManualBookOutput>> {
    if (!failure.errors!.includes(CatalogErrors.EDITION_ALREADY_EXISTS) || edition.isbn13 === undefined) {
      return Result.fail(failure.errors!);
    }
    const winner = await this.editions.findByIsbn13(edition.isbn13);
    if (winner.isFailure) return Result.fail(winner.errors!);
    if (!winner.instance) return Result.fail(failure.errors!);
    return this.toOutput(winner.instance, false);
  }

  private toOutput(edition: Edition, created: boolean): Result<AddManualBookOutput> {
    return Result.ok({ workId: edition.workId, editionId: edition.id, created });
  }
}
