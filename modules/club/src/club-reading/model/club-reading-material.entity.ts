import { EmbeddedVideo, Entity, EntityProps, Id, Result, Url } from '@literaclubs/shared';
import { ClubErrors } from '../../club.errors';
import { ClubReadingMaterialKind } from './club-reading-material-kind.enum';
import { ClubReadingVideoRole } from './club-reading-video-role.enum';
import { MaterialDescription } from './material-description.vo';
import { MaterialTitle } from './material-title.vo';

const VALID_VIDEO_ROLES: readonly string[] = Object.values(ClubReadingVideoRole);

/** A material of a stage (`stageId`) or of the whole reading (`stageId: null`). */
export interface ClubReadingMaterialProps extends EntityProps {
  stageId: string | null;
  kind: ClubReadingMaterialKind;
  title: string;
  description: string | null;
  url: string | null;
  mediaId: string | null;
  videoRole?: ClubReadingVideoRole | null;
  addedBy: string;
}

/** What a person sends for a material; the media id is added once the file is stored. */
export type MaterialDraft = {
  stageId: string | null;
  title: string;
  description?: string | null;
  kind: ClubReadingMaterialKind;
  url?: string | null;
  videoRole?: ClubReadingVideoRole | null;
};

/** The material's own rules: a trimmed title, an optional description, and a file, link, or embedded video. */
export class ClubReadingMaterial extends Entity<ClubReadingMaterial, ClubReadingMaterialProps> {
  private constructor(props: ClubReadingMaterialProps) {
    super(props);
  }

  static create(props: ClubReadingMaterialProps): ClubReadingMaterial {
    const result = ClubReadingMaterial.tryCreate(props);
    result.validator.throwsIfFailed();
    return result.instance;
  }

  /**
   * `file` has a media id, no url, no videoRole;
   * `link` has an http(s) url, no media id, no videoRole;
   * `video` has an `EmbeddedVideo` url, a valid `videoRole`, and no media id.
   */
  static tryCreate(props: ClubReadingMaterialProps): Result<ClubReadingMaterial> {
    const ids = Result.combine([
      Id.tryCreate(props.id),
      Id.tryCreate(props.addedBy),
      props.stageId === null ? Result.ok() : Id.tryCreate(props.stageId),
      props.mediaId === null ? Result.ok() : Id.tryCreate(props.mediaId),
    ]);
    if (ids.isFailure) {
      return Result.fail(ids.errors!);
    }
    const title = MaterialTitle.tryCreate(props.title);
    if (title.isFailure) {
      return Result.fail(title.errors!);
    }
    const description =
      props.description === null || props.description === undefined
        ? null
        : MaterialDescription.tryCreate(props.description);
    if (description !== null && description.isFailure) {
      return Result.fail(description.errors!);
    }

    const rawVideoRole = props.videoRole ?? null;
    const kindShape = ClubReadingMaterial.checkKind(props, rawVideoRole);
    if (kindShape.isFailure) {
      return Result.fail(kindShape.errors!);
    }

    let url: string | null = null;
    let videoRole: ClubReadingVideoRole | null = null;
    if (props.kind === ClubReadingMaterialKind.Link) {
      const parsed = typeof props.url === 'string' ? Url.tryCreate(props.url) : null;
      if (parsed === null || parsed.isFailure) {
        return Result.fail(ClubErrors.CLUB_READING_MATERIAL_URL_INVALID);
      }
      url = parsed.instance.value;
    } else if (props.kind === ClubReadingMaterialKind.Video) {
      if (typeof rawVideoRole !== 'string' || !VALID_VIDEO_ROLES.includes(rawVideoRole)) {
        return Result.fail(ClubErrors.CLUB_READING_MATERIAL_VIDEO_ROLE_INVALID);
      }
      const parsed = EmbeddedVideo.tryCreate(props.url as string);
      if (parsed.isFailure) {
        return Result.fail(parsed.errors!);
      }
      url = parsed.instance.value;
      videoRole = rawVideoRole as ClubReadingVideoRole;
    }

    return Result.ok(
      new ClubReadingMaterial({
        ...props,
        id: ids.instance[0].value,
        title: title.instance.value,
        description: description === null || description.instance.value === '' ? null : description.instance.value,
        url,
        videoRole,
      }),
    );
  }

  private static checkKind(props: ClubReadingMaterialProps, videoRole: ClubReadingVideoRole | null): Result<void> {
    if (props.kind === ClubReadingMaterialKind.File) {
      return props.mediaId !== null && props.url === null && videoRole === null
        ? Result.ok()
        : Result.fail(ClubErrors.CLUB_READING_MATERIAL_KIND_INVALID);
    }
    if (props.kind === ClubReadingMaterialKind.Link) {
      return props.mediaId === null && videoRole === null
        ? Result.ok()
        : Result.fail(ClubErrors.CLUB_READING_MATERIAL_KIND_INVALID);
    }
    if (props.kind === ClubReadingMaterialKind.Video) {
      return props.mediaId === null ? Result.ok() : Result.fail(ClubErrors.CLUB_READING_MATERIAL_KIND_INVALID);
    }
    return Result.fail(ClubErrors.CLUB_READING_MATERIAL_KIND_INVALID);
  }
}
