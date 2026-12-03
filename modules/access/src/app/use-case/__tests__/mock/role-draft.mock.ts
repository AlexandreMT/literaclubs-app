import type { PlatformPermission } from '@literaclubs/shared';
import type { RoleDraftInput } from '../../../dto';
import { SYSTEM_ROLE_DEFAULTS } from '../../../../role';

const ADDED: PlatformPermission[] = ['account.ban', 'account.view_personal', 'metrics.view'];

/** C3 in the mockup: Moderação gains ban, personal data and metrics, and loses verified links. */
export const C3_DRAFT: RoleDraftInput = {
  name: SYSTEM_ROLE_DEFAULTS.moderator.name,
  description: SYSTEM_ROLE_DEFAULTS.moderator.description,
  permissions: [...SYSTEM_ROLE_DEFAULTS.moderator.permissions.filter((key) => key !== 'links.manage'), ...ADDED],
};
