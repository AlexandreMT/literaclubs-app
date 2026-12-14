import { ClubDescription, ClubName } from '@literaclubs/club';
import { v } from '@/shared/components/form/validator';

export const clubIdentitySchema = v.defineObject({
  name: ClubName,
  description: { vo: ClubDescription, optional: true },
});
export type ClubIdentityFormData = v.infer<typeof clubIdentitySchema>;
