import { RoleDescription, RoleName } from '@literaclubs/access';
import { v } from '@/shared/components/form/validator';

// The only values this client file takes from `@literaclubs/access`: the role's own text rules, so the
// dialog and the API accept the same names and descriptions.
export const newRoleSchema = v.defineObject({ name: { vo: RoleName }, description: { vo: RoleDescription } });
export type NewRoleFormData = v.infer<typeof newRoleSchema>;
