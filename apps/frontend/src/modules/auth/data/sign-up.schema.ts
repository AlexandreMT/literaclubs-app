import { Email, PersonName, StrongPassword } from '@literaclubs/shared';
import { v } from '@/shared/components/form/validator';

export const signUpSchema = v.defineObject({ name: PersonName, email: Email, password: StrongPassword });
export type SignUpFormData = v.infer<typeof signUpSchema>;
