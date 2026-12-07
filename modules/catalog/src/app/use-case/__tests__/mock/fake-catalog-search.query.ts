import { Result } from '@literaclubs/shared';
import type { CatalogSearchQuery, OwnSearchHitDTO } from '../../..';

type SearchInput = Parameters<CatalogSearchQuery['execute']>[0];

export class FakeCatalogSearchQuery implements CatalogSearchQuery {
  hits: OwnSearchHitDTO[] = [];
  failWith?: string;
  readonly calls: SearchInput[] = [];

  async execute(input: SearchInput): Promise<Result<OwnSearchHitDTO[]>> {
    this.calls.push(input);
    return this.failWith ? Result.fail(this.failWith) : Result.ok(this.hits);
  }
}

/** A complete own hit; fields are overridden one by one. */
export function ownHit(overrides: Partial<OwnSearchHitDTO> = {}): OwnSearchHitDTO {
  return {
    workId: 'work-1',
    title: 'O Alienista',
    authors: ['Machado de Assis'],
    normalizedTitle: 'alienista',
    normalizedFirstAuthor: 'machado de assis',
    externalWorkIds: [],
    isbn13s: [],
    unreviewed: true,
    ...overrides,
  };
}
