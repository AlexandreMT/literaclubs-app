import { Id, Result, TransactionManager, UseCase } from '@literaclubs/shared';
import { CatalogErrors } from '../../catalog.errors';
import { Author, AuthorRepository } from '../../author';
import { BookCandidate, Edition, EditionRepository } from '../../edition';
import { CatalogTextNormalizer, ExternalRef, ReviewStatus } from '../../record';
import { Work, WorkRepository } from '../../work';
import { ImportedBookDTO } from '../dto';
import { CandidateSanitizer, SanitizedCandidate, WorkMatch, WorkMatching } from '../service';

export interface RegisterCandidateInput {
  candidate: BookCandidate;
  accountId: string;
}

export type RegisterCandidateOutput = ImportedBookDTO;

// Everything one import writes, built before the first write. `work` is written only when `workWrite` says so.
type ImportPlan = {
  newAuthors: Author[];
  work: Work;
  workWrite: 'create' | 'update' | 'none';
  edition: Edition;
  source: ExternalRef;
};

/** The value inside a Result, or a throw that rolls the transaction back (and that Result.tryAsync turns back). */
const unwrap = <T>(result: Result<T>): T => {
  result.validator.throwsIfFailed();
  return result.instance;
};

/** Puts a source's book in the catalog, reusing the edition, work and authors it already holds. */
export class RegisterCandidate implements UseCase<RegisterCandidateInput, RegisterCandidateOutput> {
  constructor(
    private readonly works: WorkRepository,
    private readonly editions: EditionRepository,
    private readonly authors: AuthorRepository,
    private readonly transactions: TransactionManager,
  ) {}

  async execute(input: RegisterCandidateInput): Promise<Result<RegisterCandidateOutput>> {
    const sanitized = CandidateSanitizer.sanitize(input.candidate);
    if (sanitized.isFailure) return Result.fail(sanitized.errors!);

    const first = await this.register(sanitized.instance, input.accountId);
    // Lost the race for the work with no edition to answer: register again, now matching the work that won.
    if (first.isFailure && first.errors!.includes(CatalogErrors.WORK_ALREADY_EXISTS)) {
      return this.register(sanitized.instance, input.accountId);
    }
    return first;
  }

  private async register(candidate: SanitizedCandidate, accountId: string): Promise<Result<RegisterCandidateOutput>> {
    const known = await this.findEditionFromSource(candidate.source);
    if (known.isFailure) return Result.fail(known.errors!);
    if (known.instance) return this.toOutput(known.instance, false);

    const match = await this.match(candidate);
    if (match.isFailure) return Result.fail(match.errors!);
    if (match.instance.kind === 'existing_edition') return this.toOutput(match.instance.edition, false);

    const plan = await this.plan(match.instance, candidate, accountId);
    if (plan.isFailure) return Result.fail(plan.errors!);

    const persisted = await this.persist(plan.instance);
    if (persisted.isFailure) return this.recoverFromRace(persisted, plan.instance);
    return this.toOutput(plan.instance.edition, true);
  }

  private findEditionFromSource(source: ExternalRef): Promise<Result<Edition | null>> {
    return this.editions.findBySource(source);
  }

  private async match(candidate: SanitizedCandidate): Promise<Result<WorkMatch>> {
    const key = WorkMatching.keyOf(candidate.work.title, candidate.work.authors);
    const { isbn13 } = candidate.edition;
    const [editionByIsbn, workByExternalRef, workByTitleAndAuthor] = await Promise.all([
      isbn13 === undefined ? Result.ok(null) : this.editions.findByIsbn13(isbn13),
      this.findWorkByExternalId(candidate),
      key.normalizedFirstAuthor === null
        ? Result.ok(null)
        : this.works.findByTitleAndFirstAuthor(key.normalizedTitle, key.normalizedFirstAuthor),
    ]);

    const lookups = Result.combine([editionByIsbn, workByExternalRef, workByTitleAndAuthor]);
    if (lookups.isFailure) return Result.fail(lookups.errors!);
    return Result.ok(
      WorkMatching.decide({
        editionByIsbn: editionByIsbn.instance,
        workByExternalRef: workByExternalRef.instance,
        workByTitleAndAuthor: workByTitleAndAuthor.instance,
      }),
    );
  }

  private async findWorkByExternalId(candidate: SanitizedCandidate): Promise<Result<Work | null>> {
    const ref = this.workRef(candidate);
    return ref === null ? Result.ok(null) : this.works.findByExternalRef(ref);
  }

  private workRef(candidate: SanitizedCandidate): ExternalRef | null {
    const externalId = candidate.work.externalWorkId;
    return externalId === undefined ? null : { provider: candidate.source.provider, externalId };
  }

  private async plan(match: WorkMatch, candidate: SanitizedCandidate, accountId: string): Promise<Result<ImportPlan>> {
    if (match.kind === 'existing_work') return this.planOnExistingWork(match.work, candidate, accountId);
    return this.planOnNewWork(candidate, accountId);
  }

  private planOnExistingWork(work: Work, candidate: SanitizedCandidate, accountId: string): Result<ImportPlan> {
    const edition = this.buildEdition(Id.createUUID(), work.id, candidate, accountId);
    if (edition.isFailure) return Result.fail(edition.errors!);
    const remembered = this.rememberWorkRef(work, candidate);
    if (remembered.isFailure) return Result.fail(remembered.errors!);
    const workWrite = remembered.instance === work ? 'none' : 'update';
    return Result.ok({
      newAuthors: [],
      work: remembered.instance,
      workWrite,
      edition: edition.instance,
      source: candidate.source,
    });
  }

  private rememberWorkRef(work: Work, candidate: SanitizedCandidate): Result<Work> {
    const ref = this.workRef(candidate);
    return ref === null ? Result.ok(work) : work.addExternalRef(ref);
  }

  private async planOnNewWork(candidate: SanitizedCandidate, accountId: string): Promise<Result<ImportPlan>> {
    const editionId = Id.createUUID();
    const workId = Id.createUUID();
    const people = await this.resolveAuthors(candidate);
    if (people.isFailure) return Result.fail(people.errors!);
    const edition = this.buildEdition(editionId, workId, candidate, accountId);
    if (edition.isFailure) return Result.fail(edition.errors!);
    const work = this.buildWork(workId, editionId, people.instance.all, candidate, accountId);
    if (work.isFailure) return Result.fail(work.errors!);
    return Result.ok({
      newAuthors: people.instance.created,
      work: work.instance,
      workWrite: 'create',
      edition: edition.instance,
      source: candidate.source,
    });
  }

  // The stored author with the same normalized name, else a new one; in the order the source listed them.
  private async resolveAuthors(candidate: SanitizedCandidate): Promise<Result<{ all: Author[]; created: Author[] }>> {
    const names = candidate.work.authors;
    const keys = names.map((name) => CatalogTextNormalizer.personName(name));
    const found = await this.authors.findByNormalizedNames(keys);
    if (found.isFailure) return Result.fail(found.errors!);

    const created: Author[] = [];
    const all: Author[] = [];
    for (const [index, name] of names.entries()) {
      const stored = found.instance.find((author) => author.normalizedName === keys[index]);
      const author = stored ? Result.ok(stored) : this.buildAuthor(name, candidate);
      if (author.isFailure) return Result.fail(author.errors!);
      if (!stored) created.push(author.instance);
      all.push(author.instance);
    }
    return Result.ok({ all, created });
  }

  private buildAuthor(name: string, candidate: SanitizedCandidate): Result<Author> {
    return Author.tryCreate({ id: Id.createUUID(), name, source: candidate.source });
  }

  private buildWork(
    workId: string,
    editionId: string,
    authors: Author[],
    candidate: SanitizedCandidate,
    accountId: string,
  ): Result<Work> {
    const ref = this.workRef(candidate);
    return Work.tryCreate({
      id: workId,
      title: candidate.work.title,
      authorIds: authors.map((author) => author.id),
      originalLanguage: candidate.work.originalLanguage,
      defaultEditionId: editionId,
      externalRefs: ref === null ? [] : [ref],
      reviewStatus: ReviewStatus.UNREVIEWED,
      source: { provider: candidate.source.provider, externalId: ref?.externalId ?? candidate.source.externalId },
      createdBy: accountId,
    });
  }

  private buildEdition(id: string, workId: string, candidate: SanitizedCandidate, accountId: string): Result<Edition> {
    return Edition.tryCreate({
      ...candidate.edition,
      id,
      workId,
      reviewStatus: ReviewStatus.UNREVIEWED,
      source: candidate.source,
      createdBy: accountId,
    });
  }

  // Checks are done; a failed write throws so the transaction rolls back, and tryAsync turns it into a failure.
  private persist(plan: ImportPlan): Promise<Result<void>> {
    return Result.tryAsync(() =>
      this.transactions.runInTransaction(async (tx) => {
        for (const author of plan.newAuthors) unwrap(await this.authors.create(author, tx));
        if (plan.workWrite === 'create') unwrap(await this.works.create(plan.work, tx));
        if (plan.workWrite === 'update') unwrap(await this.works.update(plan.work, tx));
        unwrap(await this.editions.create(plan.edition, tx));
      }),
    );
  }

  // A concurrent import took the ISBN-13, the source ref or the work's external ref first: answer the edition it stored.
  private async recoverFromRace(failure: Result<void>, plan: ImportPlan): Promise<Result<RegisterCandidateOutput>> {
    const lostRace = failure.errors!.some(
      (code) => code === CatalogErrors.EDITION_ALREADY_EXISTS || code === CatalogErrors.WORK_ALREADY_EXISTS,
    );
    if (!lostRace) return Result.fail(failure.errors!);
    const winner = await this.findWinner(plan);
    if (winner.isFailure) return Result.fail(winner.errors!);
    if (!winner.instance) return Result.fail(failure.errors!);
    return this.toOutput(winner.instance, false);
  }

  private async findWinner(plan: ImportPlan): Promise<Result<Edition | null>> {
    if (plan.edition.isbn13 !== undefined) {
      const byIsbn = await this.editions.findByIsbn13(plan.edition.isbn13);
      if (byIsbn.isFailure || byIsbn.instance) return byIsbn;
    }
    return this.editions.findBySource(plan.source);
  }

  private toOutput(edition: Edition, created: boolean): Result<RegisterCandidateOutput> {
    return Result.ok({ workId: edition.workId, editionId: edition.id, created });
  }
}
