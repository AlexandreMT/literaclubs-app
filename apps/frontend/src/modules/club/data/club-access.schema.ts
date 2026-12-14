import { ClubErrors, ClubRules, ClubVisibility, JoinPolicy, MemberLimit } from '@literaclubs/club';
import { v } from '@/shared/components/form/validator';
import { enumField } from './club-enum-field.util';

export const clubAccessSchema = v.defineObject({
  visibility: enumField(Object.values(ClubVisibility), ClubErrors.CLUB_VISIBILITY_INVALID),
  joinPolicy: enumField(Object.values(JoinPolicy), ClubErrors.CLUB_JOIN_POLICY_INVALID),
  rules: ClubRules,
  memberLimit: { vo: MemberLimit, optional: true },
});
export type ClubAccessFormData = v.infer<typeof clubAccessSchema>;
