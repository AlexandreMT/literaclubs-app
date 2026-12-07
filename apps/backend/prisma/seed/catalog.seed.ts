import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Author, Edition, ReviewStatus, Work } from '@literaclubs/catalog';
import { PrismaClient } from '@prisma/client';

export type CatalogSeedRow = {
  workId: string;
  editionId: string;
  authorId: string;
  title: string;
  authorName: string;
};
export type CatalogSeed = { author: Author; work: Work; edition: Edition };

const MANUAL = { provider: 'manual' };

export function loadCatalogSeedRows(): CatalogSeedRow[] {
  const content = readFileSync(join(__dirname, 'data/catalog.json'), 'utf-8');
  return JSON.parse(content) as CatalogSeedRow[];
}

/** Builds each row through the entities; stops listing every refused row. */
export function toCatalogSeeds(rows: CatalogSeedRow[]): CatalogSeed[] {
  const seeds: CatalogSeed[] = [];
  const refused: string[] = [];

  for (const row of rows) {
    const author = Author.tryCreate({
      id: row.authorId,
      name: row.authorName,
      source: MANUAL,
    });
    const work = Work.tryCreate({
      id: row.workId,
      title: row.title,
      authorIds: [row.authorId],
      defaultEditionId: row.editionId,
      externalRefs: [],
      reviewStatus: ReviewStatus.UNREVIEWED,
      source: MANUAL,
    });
    const edition = Edition.tryCreate({
      id: row.editionId,
      workId: row.workId,
      title: row.title,
      format: 'physical',
      reviewStatus: ReviewStatus.UNREVIEWED,
      source: MANUAL,
    });
    if (author.isFailure || work.isFailure || edition.isFailure) {
      const problems = [author, work, edition].flatMap((result) =>
        result.isFailure ? result.errors : [],
      );
      refused.push(`${row.title}: ${problems.join(', ')}`);
    } else {
      seeds.push({
        author: author.instance,
        work: work.instance,
        edition: edition.instance,
      });
    }
  }

  if (refused.length > 0) {
    throw new Error(`Invalid catalog seed rows:\n${refused.join('\n')}`);
  }
  return seeds;
}

/** Upserts authors, then works, then editions, then the work-author links, so a second run changes nothing. */
export async function seedCatalog(prisma: PrismaClient): Promise<void> {
  const seeds = toCatalogSeeds(loadCatalogSeedRows());

  for (const { author } of seeds) {
    const columns = {
      name: author.name,
      normalizedName: author.normalizedName,
      sourceProvider: author.source.provider,
      sourceExternalId: author.source.externalId ?? null,
    };
    await prisma.author.upsert({
      where: { id: author.id },
      create: { id: author.id, ...columns },
      update: columns,
    });
  }

  for (const { work } of seeds) {
    const columns = {
      title: work.title,
      normalizedTitle: work.normalizedTitle,
      originalLanguage: work.originalLanguage ?? null,
      defaultEditionId: work.defaultEditionId ?? null,
      reviewStatus: work.reviewStatus,
      sourceProvider: work.source.provider,
      sourceExternalId: work.source.externalId ?? null,
    };
    await prisma.work.upsert({
      where: { id: work.id },
      create: { id: work.id, ...columns },
      update: columns,
    });
  }

  for (const { edition } of seeds) {
    const columns = {
      workId: edition.workId,
      title: edition.title,
      format: edition.format,
      reviewStatus: edition.reviewStatus,
      sourceProvider: edition.source.provider,
      sourceExternalId: edition.source.externalId ?? null,
    };
    await prisma.edition.upsert({
      where: { id: edition.id },
      create: { id: edition.id, ...columns },
      update: columns,
    });
  }

  for (const { work } of seeds) {
    for (const [position, authorId] of work.authorIds.entries()) {
      await prisma.workAuthor.upsert({
        where: { workId_authorId: { workId: work.id, authorId } },
        create: { workId: work.id, authorId, position },
        update: { position },
      });
    }
  }
}
