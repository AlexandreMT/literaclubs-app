import {
  CLUB_READING_MATERIAL_DESCRIPTION_MAX_LENGTH,
  CLUB_READING_MATERIAL_TITLE_MAX_LENGTH,
  ClubErrors,
  ClubReadingVideoRole,
} from '@literaclubs/club';
import { EmbeddedVideo, Result, Text } from '@literaclubs/shared';
import { v } from '@/shared/components/form/validator';

const TitleField = {
  tryCreate(raw: string): Result<{ value: string }> {
    const result = Text.tryCreate(raw, { minLength: 1, maxLength: CLUB_READING_MATERIAL_TITLE_MAX_LENGTH });
    if (result.isOk) return Result.ok({ value: result.instance.value });
    return Result.fail(
      typeof raw === 'string' && raw.trim().length > CLUB_READING_MATERIAL_TITLE_MAX_LENGTH
        ? ClubErrors.CLUB_READING_MATERIAL_TITLE_TOO_LONG
        : ClubErrors.CLUB_READING_MATERIAL_TITLE_REQUIRED,
    );
  },
};

const DescriptionField = {
  tryCreate(raw: string): Result<{ value: string }> {
    const value = typeof raw === 'string' ? raw.trim() : '';
    return value.length > CLUB_READING_MATERIAL_DESCRIPTION_MAX_LENGTH
      ? Result.fail(ClubErrors.CLUB_READING_MATERIAL_DESCRIPTION_TOO_LONG)
      : Result.ok({ value });
  },
};

const LinkField = {
  tryCreate(raw: string): Result<{ value: string }> {
    const value = typeof raw === 'string' ? raw.trim() : '';
    try {
      const { protocol } = new URL(value);
      if (protocol === 'http:' || protocol === 'https:') return Result.ok({ value });
    } catch {
      // Falls through to the refusal below.
    }
    return Result.fail(ClubErrors.CLUB_READING_MATERIAL_URL_INVALID);
  },
};

/** The text fields of a material (a file or a link); the file itself is picked and checked apart from the form. */
export const clubReadingMaterialSchema = v.defineObject({
  title: TitleField,
  description: { vo: DescriptionField, optional: true },
  url: { vo: LinkField, optional: true },
});
export type ClubReadingMaterialFormData = v.infer<typeof clubReadingMaterialSchema>;

export const CLUB_READING_VIDEO_ROLES = [
  ClubReadingVideoRole.Support,
  ClubReadingVideoRole.Live,
  ClubReadingVideoRole.Recording,
] as const;

export type ClubReadingVideoRoleValue = (typeof CLUB_READING_VIDEO_ROLES)[number];

const VideoRoleField = {
  tryCreate(raw: string): Result<{ value: ClubReadingVideoRoleValue }> {
    return CLUB_READING_VIDEO_ROLES.includes(raw as ClubReadingVideoRoleValue)
      ? Result.ok({ value: raw as ClubReadingVideoRoleValue })
      : Result.fail(ClubErrors.CLUB_READING_MATERIAL_VIDEO_ROLE_INVALID);
  },
};

/** The fields of an embedded video material (URL, role, title, and optional description). */
export const clubReadingVideoMaterialSchema = v.defineObject({
  title: TitleField,
  url: EmbeddedVideo,
  videoRole: VideoRoleField,
  description: { vo: DescriptionField, optional: true },
});
export type ClubReadingVideoMaterialFormData = v.infer<typeof clubReadingVideoMaterialSchema>;

/** The title a picked file gets: its name without the extension, cut to the title limit ("Mapa do Rio.pdf" → "Mapa do Rio"). */
export function materialTitleOf(fileName: string): string {
  const base = fileName.replace(/\.[^./\\]+$/, '').trim();
  return (base === '' ? fileName.trim() : base).slice(0, CLUB_READING_MATERIAL_TITLE_MAX_LENGTH);
}
