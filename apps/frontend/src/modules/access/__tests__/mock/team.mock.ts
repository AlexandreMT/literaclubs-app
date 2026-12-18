import type { AccountLookupDTO, RoleDetailDTO, TeamMemberDTO } from '@literaclubs/access';
import { PLATFORM_PERMISSIONS, type PlatformPermission } from '@literaclubs/shared';

// The roles and people of the mockup's team screen (P1, P2), typed as the API answers them.

export const HELENA_ID = '00000000-0000-4000-8000-000000000001';
export const TOMAS_ID = '00000000-0000-4000-8000-000000000002';
export const JOANA_ID = '00000000-0000-4000-8000-000000000003';
export const PAULO_ID = '00000000-0000-4000-8000-000000000004';
const CURADORIA_ID = '00000000-0000-4000-8000-0000000000c1';

export const MODERATOR_KEYS: PlatformPermission[] = [
  'reports.review',
  'content.hide',
  'account.warn',
  'account.suspend',
  'club.suspend',
  'links.manage',
];

const OPS_KEYS: PlatformPermission[] = [
  'reports.review',
  'content.hide',
  'account.warn',
  'account.suspend',
  'account.ban',
  'club.suspend',
  'links.manage',
  'account.view_personal',
  'data_requests.handle',
  'legal_docs.publish',
  'metrics.view',
  'audit.view',
];

function role(fields: Pick<RoleDetailDTO, 'ref' | 'id' | 'key' | 'name' | 'permissions'> & Partial<RoleDetailDTO>) {
  const detail: RoleDetailDTO = {
    description: '',
    isSystem: fields.key !== null,
    lockedPermissions: [],
    unavailablePermissions: ['roles.manage'],
    assignable: true,
    version: 1,
    peopleCount: 1,
    updatedAt: '2026-11-28T12:00:00.000Z',
    updatedBy: null,
    ...fields,
  };
  return detail;
}

export const superAdmin = role({
  ref: 'super_admin',
  id: '00000000-0000-4000-8000-0000000000a1',
  key: 'super_admin',
  name: 'Super admin',
  permissions: [...PLATFORM_PERMISSIONS],
  lockedPermissions: ['roles.manage'],
  unavailablePermissions: [],
});

export const moderator = role({
  ref: 'moderator',
  id: '00000000-0000-4000-8000-0000000000a2',
  key: 'moderator',
  name: 'Moderação',
  permissions: MODERATOR_KEYS,
});

export const opsAdmin = role({
  ref: 'ops_admin',
  id: '00000000-0000-4000-8000-0000000000a3',
  key: 'ops_admin',
  name: 'Operações',
  permissions: OPS_KEYS,
});

export const userRole = role({
  ref: 'user',
  id: '00000000-0000-4000-8000-0000000000a4',
  key: 'user',
  name: 'Pessoa usuária',
  permissions: [],
  unavailablePermissions: [...PLATFORM_PERMISSIONS],
  assignable: false,
});

export const curadoria = role({
  ref: CURADORIA_ID,
  id: CURADORIA_ID,
  key: null,
  name: 'Curadoria de catálogo',
  permissions: ['catalog.review', 'catalog.edit', 'genres.manage'],
});

export const allRoles: RoleDetailDTO[] = [superAdmin, moderator, opsAdmin, userRole, curadoria];

const refOf = ({ ref, id, key, name }: RoleDetailDTO) => ({ ref, id, key, name });

export const paulo: AccountLookupDTO = {
  account: {
    id: PAULO_ID,
    name: 'Paulo Mendes',
    email: 'paulo.mendes@exemplo.com.br',
    locale: 'pt-BR',
    createdAt: '2025-03-10T15:00:00.000Z',
  },
  roles: [],
};

export const pauloModerator: AccountLookupDTO = { ...paulo, roles: [refOf(moderator)] };

export const helena: TeamMemberDTO = {
  account: {
    id: HELENA_ID,
    name: 'Helena Duarte',
    email: 'helena@literaclubs.com.br',
    locale: 'pt-BR',
    createdAt: '2025-01-01T12:00:00.000Z',
  },
  roles: [
    {
      role: refOf(superAdmin),
      assignedAt: '2026-03-12T15:00:00.000Z',
      assignedBy: { id: TOMAS_ID, name: 'Tomás Ribeiro' },
      lock: 'CANNOT_REMOVE_OWN_SUPER_ADMIN',
    },
  ],
};

export const tomas: TeamMemberDTO = {
  account: {
    id: TOMAS_ID,
    name: 'Tomás Ribeiro',
    email: 'tomas@literaclubs.com.br',
    locale: 'pt-BR',
    createdAt: '2025-01-01T12:00:00.000Z',
  },
  roles: [
    { role: refOf(superAdmin), assignedAt: '2026-01-09T15:00:00.000Z', assignedBy: null, lock: 'LAST_SUPER_ADMIN' },
    { role: refOf(opsAdmin), assignedAt: '2026-01-09T15:00:00.000Z', assignedBy: null, lock: null },
  ],
};

export const joana: TeamMemberDTO = {
  account: {
    id: JOANA_ID,
    name: 'Joana Bastos',
    email: 'joana.bastos@literaclubs.com.br',
    locale: 'pt-BR',
    createdAt: '2025-01-01T12:00:00.000Z',
  },
  roles: [
    {
      role: refOf(moderator),
      assignedAt: '2026-06-04T15:00:00.000Z',
      assignedBy: { id: TOMAS_ID, name: 'Tomás Ribeiro' },
      lock: null,
    },
  ],
};
