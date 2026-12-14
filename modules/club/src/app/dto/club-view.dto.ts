import type { ClubRecordDTO } from './club-record.dto';

/** A club as the screens show it: genres named in the request locale and the cover as a URL. */
export type ClubViewDTO = Omit<ClubRecordDTO, 'genreIds' | 'coverMediaId' | 'creatorId'> & {
  genres: { id: string; name: string }[];
  coverUrl: string | null;
};
