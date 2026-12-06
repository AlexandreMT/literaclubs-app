import { Password, StrongPassword } from '@literaclubs/shared';
import { v } from '@/shared/components/form/validator';

export const passwordChangeSchema = v.defineObject({ currentPassword: Password, newPassword: StrongPassword });
export type PasswordChangeFormData = v.infer<typeof passwordChangeSchema>;
