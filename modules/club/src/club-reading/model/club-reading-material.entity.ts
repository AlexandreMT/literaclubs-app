import type { EntityProps } from '@literaclubs/shared';
import type { ClubReadingMaterialKind } from './club-reading-material-kind.enum';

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
