import type { EmbeddedVideoViewDTO } from '@literaclubs/shared';
import type { ClubRecordDTO } from './club-record.dto';

/** A club as the screens show it: genres named in the request locale, cover as a URL, and parsed intro video. */
export type ClubViewDTO = Omit<ClubRecordDTO, 'genreIds' | 'coverMediaId' | 'creatorId'> & {
  genres: { id: string; name: string }[];
  coverUrl: string | null;
  introVideo: EmbeddedVideoViewDTO | null;
};
