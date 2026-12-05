import { Email, Password } from '@literaclubs/shared';
import { v } from '@/shared/components/form/validator';

// The kernel `Password` only requires a value: the server judges whether it is the account's password.
export const emailChangeSchema = v.defineObject({ newEmail: Email, currentPassword: Password });
export type EmailChangeFormData = v.infer<typeof emailChangeSchema>;
