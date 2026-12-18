import type { DocumentStoreProvider, MediaErrors } from '@literaclubs/media';
import { Result, TimeZone, type UseCase } from '@literaclubs/shared';
import { ClubErrors } from '../../club.errors';
import { ClubReadingMaterialKind, type ClubReadingRepository } from '../../club-reading';
import type { ClubReadingMaterialDownloadOutput } from '../dto';
import type { ClubReadingAccess } from './club-reading-access.service';

// Domain cross-module imports are type-only, so the media code is checked against its catalog, not imported.
const MEDIA_NOT_FOUND = 'MEDIA_NOT_FOUND' satisfies (typeof MediaErrors)['MEDIA_NOT_FOUND'];

export type GetClubReadingMaterialDownloadInput = {
  userId: string | null;
  clubSlug: string;
  readingSlug: string;
  materialId: string;
};

/** Where a member opens a material: a link answers its url, a file a signed download; a stage's opens on its day. */
export class GetClubReadingMaterialDownload implements UseCase<
  GetClubReadingMaterialDownloadInput,
  ClubReadingMaterialDownloadOutput
> {
  constructor(
    private readonly access: ClubReadingAccess,
    private readonly readings: ClubReadingRepository,
    private readonly documents: DocumentStoreProvider,
    private readonly clock: () => Date,
  ) {}

  async execute(input: GetClubReadingMaterialDownloadInput): Promise<Result<ClubReadingMaterialDownloadOutput>> {
    const viewer = await this.access.forViewing(input.clubSlug, input.userId);
    if (viewer.isFailure) return Result.fail(viewer.errors!);
    if (!viewer.instance.isActiveMember) return Result.fail(ClubErrors.CLUB_READING_FORBIDDEN);

    const found = await this.readings.findLiveBySlug(viewer.instance.clubId, input.readingSlug);
    if (found.isFailure) return Result.fail(found.errors!);
    const reading = found.instance;
    if (reading === null || reading.deletedAt !== null) return Result.fail(ClubErrors.CLUB_READING_NOT_FOUND);
    const material = reading.materials.find((candidate) => candidate.id === input.materialId);
    if (material === undefined) return Result.fail(ClubErrors.CLUB_READING_MATERIAL_NOT_FOUND);

    const availableOn = reading.materialAvailableOn(input.materialId, viewer.instance.timeZone);
    if (availableOn.isFailure) return Result.fail(availableOn.errors!);
    const today = TimeZone.create(viewer.instance.timeZone).localDateOf(this.clock());
    const gated = !viewer.instance.canManage && reading.concludedAt === null;
    if (gated && availableOn.instance !== null && today < availableOn.instance) {
      return Result.ok({ outcome: 'not_yet_available', availableOn: availableOn.instance });
    }

    if (material.kind === ClubReadingMaterialKind.Link || material.kind === ClubReadingMaterialKind.Video) {
      return Result.ok({ outcome: 'ready', url: material.url! });
    }
    const url = await this.documents.downloadUrl({ mediaId: material.mediaId!, baseName: material.title });
    if (url.isFailure) {
      // A file whose media is gone is a missing material, not a missing image.
      const gone = url.errors!.includes(MEDIA_NOT_FOUND);
      return Result.fail(gone ? ClubErrors.CLUB_READING_MATERIAL_NOT_FOUND : url.errors!);
    }
    return Result.ok({ outcome: 'ready', url: url.instance });
  }
}
