import { ClubDescription, ClubName } from '@literaclubs/club';
import { EmbeddedVideo } from '@literaclubs/shared';
import { v } from '@/shared/components/form/validator';

export const clubIdentitySchema = v.defineObject({
  name: ClubName,
  description: { vo: ClubDescription, optional: true },
  introVideoUrl: { vo: EmbeddedVideo, optional: true },
});
export type ClubIdentityFormData = v.infer<typeof clubIdentitySchema>;
