import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  CatalogTextNormalizer,
  Genre,
  GENRE_DEFAULT_LOCALE,
} from '@literaclubs/catalog';
import { PrismaClient } from '@prisma/client';

export type GenreSeedRow = {
  id: string;
  key: string;
  parentGenreId: string | null;
  sortOrder: number;
  name: string;
};

export function loadGenreSeedRows(): GenreSeedRow[] {
  const content = readFileSync(join(__dirname, 'data/genres.json'), 'utf-8');
  return JSON.parse(content) as GenreSeedRow[];
}

/** Builds each row through Genre.tryCreate; stops listing every refused row. */
export function toGenreSeeds(rows: GenreSeedRow[]): Genre[] {
  const genres: Genre[] = [];
  const refused: string[] = [];

  for (const row of rows) {
    const genre = Genre.tryCreate({
      id: row.id,
      key: row.key,
      parentGenreId: row.parentGenreId,
      active: true,
      sortOrder: row.sortOrder,
      translations: [{ locale: GENRE_DEFAULT_LOCALE, name: row.name }],
    });
    if (genre.isFailure) {
      refused.push(`${row.key}: ${(genre.errors ?? []).join(', ')}`);
    } else {
      genres.push(genre.instance);
    }
  }

  if (refused.length > 0) {
    throw new Error(`Invalid genre seed rows:\n${refused.join('\n')}`);
  }
  return genres;
}

/** Upserts each genre by id and replaces its translations in the same transaction, so a second run changes nothing. A parent comes before its children in the file. */
export async function seedGenres(prisma: PrismaClient): Promise<void> {
  for (const genre of toGenreSeeds(loadGenreSeedRows())) {
    const columns = {
      key: genre.key,
      parentGenreId: genre.parentGenreId,
      active: genre.active,
      sortOrder: genre.sortOrder,
    };
    await prisma.$transaction([
      prisma.genre.upsert({
        where: { id: genre.id },
        create: { id: genre.id, ...columns },
        update: columns,
      }),
      prisma.genreTranslation.deleteMany({ where: { genreId: genre.id } }),
      prisma.genreTranslation.createMany({
        data: genre.translations.map(({ locale, name }) => ({
          genreId: genre.id,
          locale,
          name,
          normalizedName: CatalogTextNormalizer.title(name),
        })),
      }),
    ]);
  }
}
