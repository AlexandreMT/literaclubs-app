import { ProfileBio } from '@literaclubs/account';
import { PersonName } from '@literaclubs/shared';
import { v } from '@/shared/components/form/validator';

// An empty bio is allowed: the API reads '' as "clear".
export const aboutSchema = v.defineObject({ name: PersonName, bio: { vo: ProfileBio, optional: true } });
export type AboutFormData = v.infer<typeof aboutSchema>;
