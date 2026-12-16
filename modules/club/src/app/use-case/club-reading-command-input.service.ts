import type { DocumentStoreProvider } from '@literaclubs/media';
import type { EditionSummaryDTO, FindWorkEditionsQuery } from '@literaclubs/catalog';
import { Id, Result, TimeZone } from '@literaclubs/shared';
import { ClubErrors } from '../../club.errors';
import type {
  ClubReading,
  ClubReadingBook,
  ClubReadingMaterialProps,
  ClubReadingRepository,
  StageInput,
} from '../../club-reading';
import type { ClubReadingStageFields, ClubReadingViewer } from '../dto';
import type { ClubReadingAccess } from './club-reading-access.service';

/** Loading, input parsing and file cleanup shared by the club reading command use cases. */
export class ClubReadingCommandInput {
  /** The live reading of a club the person may manage; a missing or removed one answers `CLUB_READING_NOT_FOUND`. */
  static async loadManaged(
    access: ClubReadingAccess,
    readings: ClubReadingRepository,
    input: { clubSlug: string; readingSlug: string; userId: string },
  ): Promise<Result<{ viewer: ClubReadingViewer; reading: ClubReading }>> {
    const viewer = await access.forManaging(input.clubSlug, input.userId);
    if (viewer.isFailure) return Result.fail(viewer.errors!);
    const found = await readings.findLiveBySlug(viewer.instance.clubId, input.readingSlug);
    if (found.isFailure) return Result.fail(found.errors!);

    const reading = found.instance;
    if (reading === null || reading.deletedAt !== null) return Result.fail(ClubErrors.CLUB_READING_NOT_FOUND);
    return Result.ok({ viewer: viewer.instance, reading });
  }

  /** The typed stage with its discussion turned into an instant in the club's zone. */
  static toStageInput(fields: ClubReadingStageFields, timeZone: string): Result<StageInput> {
    const zone = TimeZone.tryCreate(timeZone);
    if (zone.isFailure) return Result.fail(zone.errors!);
    const discussionAt = zone.instance.instantOf(fields.discussionDate, fields.discussionTime);
    if (discussionAt.isFailure) return Result.fail(ClubErrors.CLUB_READING_DISCUSSION_INVALID);
    return Result.ok({
      pageFrom: fields.pageFrom,
      pageTo: fields.pageTo,
      chapterFrom: fields.chapterFrom ?? null,
      chapterTo: fields.chapterTo ?? null,
      discussionAt: discussionAt.instance,
    });
  }

  /**
   * The book for `workId`: the requested edition (which must be of that work), else the default one when there is
   * one; `totalPages` is that edition's page count or `null`.
   */
  static async resolveBook(
    editions: FindWorkEditionsQuery,
    workId: string,
    editionId: string | null | undefined,
  ): Promise<Result<ClubReadingBook>> {
    const ids = [workId, editionId ?? null].filter((id) => id !== null);
    if (ids.some((id) => Id.tryCreate(id).isFailure)) return Result.fail(ClubErrors.CLUB_READING_BOOK_NOT_FOUND);
    const found = await editions.execute(workId);
    if (found.isFailure) return Result.fail(found.errors!);
    if (found.instance === null) return Result.fail(ClubErrors.CLUB_READING_BOOK_NOT_FOUND);
    return ClubReadingCommandInput.pickEdition(workId, found.instance, editionId ?? null);
  }

  /** Removes the files of the materials; the ids whose removal failed or threw come back as orphaned. */
  static async removeFiles(
    documents: DocumentStoreProvider,
    materials: readonly Pick<ClubReadingMaterialProps, 'mediaId'>[],
  ): Promise<string[]> {
    const mediaIds = materials.flatMap((material) => (material.mediaId === null ? [] : [material.mediaId]));
    const orphaned: string[] = [];
    for (const mediaId of mediaIds) {
      if (!(await ClubReadingCommandInput.removeFile(documents, mediaId))) orphaned.push(mediaId);
    }
    return orphaned;
  }

  private static async removeFile(documents: DocumentStoreProvider, mediaId: string): Promise<boolean> {
    try {
      return (await documents.remove({ mediaId })).isOk;
    } catch {
      return false;
    }
  }

  private static pickEdition(
    workId: string,
    list: readonly EditionSummaryDTO[],
    editionId: string | null,
  ): Result<ClubReadingBook> {
    const chosen =
      editionId === null
        ? list.find((edition) => edition.isDefault)
        : list.find((edition) => edition.editionId === editionId);
    if (editionId !== null && chosen === undefined) return Result.fail(ClubErrors.CLUB_READING_BOOK_NOT_FOUND);
    return Result.ok({ workId, editionId: chosen?.editionId ?? null, totalPages: chosen?.pageCount ?? null });
  }
}
