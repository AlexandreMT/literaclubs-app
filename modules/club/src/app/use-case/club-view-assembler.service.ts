import { EmbeddedVideo, Result } from '@literaclubs/shared';
import type { GenresByIdsQuery } from '@literaclubs/catalog';
import type { FindImageUrlsQuery } from '@literaclubs/media';
import type { ClubRecordDTO, ClubViewDTO } from '../dto';

/** Turns a stored club into the view the screens show: named genres in saved order, cover URL, no creator id. */
export class ClubViewAssembler {
  constructor(
    private readonly genres: GenresByIdsQuery,
    private readonly images: FindImageUrlsQuery,
    private readonly locale: string,
  ) {}

  async assemble(record: ClubRecordDTO, locale?: string): Promise<Result<ClubViewDTO>> {
    const genres = await this.namedGenres(record.genreIds, locale ?? this.locale);
    if (genres.isFailure) return Result.fail(genres.errors!);
    const coverUrl = await this.coverUrl(record.coverMediaId);
    if (coverUrl.isFailure) return Result.fail(coverUrl.errors!);

    const introVideo = record.introVideoUrl === null ? null : EmbeddedVideo.create(record.introVideoUrl).toView();
    const { genreIds: _genreIds, coverMediaId: _coverMediaId, creatorId: _creatorId, ...fields } = record;
    return Result.ok({ ...fields, genres: genres.instance, coverUrl: coverUrl.instance, introVideo });
  }

  private async namedGenres(genreIds: string[], locale: string): Promise<Result<{ id: string; name: string }[]>> {
    if (genreIds.length === 0) return Result.ok([]);
    const found = await this.genres.execute(genreIds, locale);
    if (found.isFailure) return Result.fail(found.errors!);

    const byId = new Map(found.instance.map((genre) => [genre.id, genre.name]));
    return Result.ok(genreIds.filter((id) => byId.has(id)).map((id) => ({ id, name: byId.get(id)! })));
  }

  private async coverUrl(mediaId: string | null): Promise<Result<string | null>> {
    if (mediaId === null) return Result.ok<string | null>(null);
    const found = await this.images.execute([mediaId]);
    if (found.isFailure) return Result.fail(found.errors!);
    return Result.ok<string | null>(found.instance.find((image) => image.mediaId === mediaId)?.url ?? null);
  }
}
