import { Entity, EntityProps, Id, Result, Url } from '@literaclubs/shared';
import { ClubErrors } from '../../club.errors';
import { ClubReadingMaterialKind } from './club-reading-material-kind.enum';
import { MaterialDescription } from './material-description.vo';
import { MaterialTitle } from './material-title.vo';

/** A material of a stage (`stageId`) or of the whole reading (`stageId: null`). */
export interface ClubReadingMaterialProps extends EntityProps {
  stageId: string | null;
  kind: ClubReadingMaterialKind;
  title: string;
  description: string | null;
  url: string | null;
  mediaId: string | null;
  addedBy: string;
}

/** What a person sends for a material; the media id is added once the file is stored. */
export type MaterialDraft = {
  stageId: string | null;
  title: string;
  description?: string | null;
  kind: ClubReadingMaterialKind;
  url?: string | null;
};

/** The material's own rules: a trimmed title, an optional description, and a file or a link (never both). */
export class ClubReadingMaterial extends Entity<ClubReadingMaterial, ClubReadingMaterialProps> {
  private constructor(props: ClubReadingMaterialProps) {
    super(props);
  }

  static create(props: ClubReadingMaterialProps): ClubReadingMaterial {
    const result = ClubReadingMaterial.tryCreate(props);
    result.validator.throwsIfFailed();
    return result.instance;
  }

  /** `file` has a media id and no url; `link` has an http(s) url and no media id. */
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

    const kindShape = ClubReadingMaterial.checkKind(props);
    if (kindShape.isFailure) {
      return Result.fail(kindShape.errors!);
    }
    let url: string | null = null;
    if (props.kind === ClubReadingMaterialKind.Link) {
      const parsed = typeof props.url === 'string' ? Url.tryCreate(props.url) : null;
      if (parsed === null || parsed.isFailure) {
        return Result.fail(ClubErrors.CLUB_READING_MATERIAL_URL_INVALID);
      }
      url = parsed.instance.value;
    }

    return Result.ok(
      new ClubReadingMaterial({
        ...props,
        id: ids.instance[0].value,
        title: title.instance.value,
        description: description === null || description.instance.value === '' ? null : description.instance.value,
        url,
      }),
    );
  }

  private static checkKind(props: ClubReadingMaterialProps): Result<void> {
    if (props.kind === ClubReadingMaterialKind.File) {
      return props.mediaId !== null && props.url === null
        ? Result.ok()
        : Result.fail(ClubErrors.CLUB_READING_MATERIAL_KIND_INVALID);
    }
    if (props.kind === ClubReadingMaterialKind.Link) {
      return props.mediaId === null ? Result.ok() : Result.fail(ClubErrors.CLUB_READING_MATERIAL_KIND_INVALID);
    }
    return Result.fail(ClubErrors.CLUB_READING_MATERIAL_KIND_INVALID);
  }
}
