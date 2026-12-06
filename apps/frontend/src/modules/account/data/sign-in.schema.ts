import { Email, Password } from '@literaclubs/shared';
import { v } from '@/shared/components/form/validator';

// The kernel `Password` only requires a value: the sign-in must not judge how strong the password is.
export const signInSchema = v.defineObject({ email: Email, password: Password });
export type SignInFormData = v.infer<typeof signInSchema>;
