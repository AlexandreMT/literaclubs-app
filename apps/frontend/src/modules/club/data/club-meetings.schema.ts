import { ClubErrors, ClubFormat, MeetingCadence } from '@literaclubs/club';
import { TimeZone } from '@literaclubs/shared';
import { v } from '@/shared/components/form/validator';
import { enumField } from './club-enum-field.util';

export const clubMeetingsSchema = v.defineObject({
  format: enumField(Object.values(ClubFormat), ClubErrors.CLUB_FORMAT_INVALID),
  meetingCadence: enumField(Object.values(MeetingCadence), ClubErrors.CLUB_MEETING_CADENCE_INVALID),
  timeZone: TimeZone,
});
export type ClubMeetingsFormData = v.infer<typeof clubMeetingsSchema>;
