import type { AccountSummaryDTO } from '@literaclubs/account';
import { AccountRole } from '../../../../account-role';
import { Role, type SystemRoleKey } from '../../../../role';
import { FakeAccountDirectoryQuery } from './fake-account-directory.query';
import { InMemoryAccessChangeRepository } from './in-memory-access-change.repository';
import { InMemoryAccountRoleRepository } from './in-memory-account-role.repository';
import { InMemoryClubModeratorDefaultRepository } from './in-memory-club-moderator-default.repository';
import { InMemoryRoleRepository } from './in-memory-role.repository';
import { InMemoryTransactionManager } from './in-memory-transaction.manager';

export const NOW = new Date('2026-12-03T10:00:00.000Z');

export const JOANA = '00000000-0000-4000-8000-000000000001';
export const LUIZA = '00000000-0000-4000-8000-000000000002';
export const ROSA = '00000000-0000-4000-8000-000000000003';
export const BENEDITO = '00000000-0000-4000-8000-000000000004';
export const CAIO = '00000000-0000-4000-8000-000000000005';
export const MARINA = '00000000-0000-4000-8000-000000000006';
export const TOMAS = '00000000-0000-4000-8000-000000000007';
export const HELENA = '00000000-0000-4000-8000-000000000008';
export const PAULO = '00000000-0000-4000-8000-000000000009';

export const SUPER_ADMIN_ROLE = '00000000-0000-4000-8000-000000000101';
export const MODERATOR_ROLE = '00000000-0000-4000-8000-000000000102';
export const OPS_ADMIN_ROLE = '00000000-0000-4000-8000-000000000103';
export const USER_ROLE = '00000000-0000-4000-8000-000000000104';
export const CURATION_ROLE = '00000000-0000-4000-8000-000000000105';

const SYSTEM_ROLE_IDS: Record<SystemRoleKey, string> = {
  super_admin: SUPER_ADMIN_ROLE,
  moderator: MODERATOR_ROLE,
  ops_admin: OPS_ADMIN_ROLE,
  user: USER_ROLE,
};

const PEOPLE: readonly { id: string; name: string }[] = [
  { id: JOANA, name: 'Joana' },
  { id: LUIZA, name: 'Luiza' },
  { id: ROSA, name: 'Rosa' },
  { id: BENEDITO, name: 'Benedito' },
  { id: CAIO, name: 'Caio' },
  { id: MARINA, name: 'Marina' },
  { id: TOMAS, name: 'Tomás' },
  { id: HELENA, name: 'Helena' },
  { id: PAULO, name: 'Paulo' },
];

const ASSIGNMENTS: readonly (readonly [account: string, role: string])[] = [
  [JOANA, MODERATOR_ROLE],
  [LUIZA, MODERATOR_ROLE],
  [LUIZA, CURATION_ROLE],
  [ROSA, MODERATOR_ROLE],
  [BENEDITO, MODERATOR_ROLE],
  [CAIO, MODERATOR_ROLE],
  [CAIO, OPS_ADMIN_ROLE],
  [MARINA, OPS_ADMIN_ROLE],
  [TOMAS, SUPER_ADMIN_ROLE],
  [TOMAS, OPS_ADMIN_ROLE],
  [HELENA, SUPER_ADMIN_ROLE],
];

const emailOf = (name: string): string => `${name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()}@exemplo.com`;

export function buildAccessScenario() {
  const roles = new InMemoryRoleRepository();
  const accountRoles = new InMemoryAccountRoleRepository(roles);
  const changes = new InMemoryAccessChangeRepository();
  const clubDefaults = new InMemoryClubModeratorDefaultRepository();
  const directory = new FakeAccountDirectoryQuery();
  const transactions = new InMemoryTransactionManager([roles, accountRoles, changes, clubDefaults]);

  for (const key of Object.keys(SYSTEM_ROLE_IDS) as SystemRoleKey[]) {
    const role = Role.createSystemRole(key, { id: SYSTEM_ROLE_IDS[key], now: NOW }).instance;
    roles.items.set(role.id, role);
  }
  const curation = Role.create({
    id: CURATION_ROLE,
    key: null,
    name: 'Curadoria de catálogo',
    description: 'Mantém as obras e os gêneros do catálogo.',
    permissions: ['catalog.review', 'catalog.edit', 'genres.manage'],
    version: 1,
    updatedBy: TOMAS,
    createdAt: NOW,
    updatedAt: NOW,
  });
  roles.items.set(curation.id, curation);

  PEOPLE.forEach(({ id, name }) => {
    const summary: AccountSummaryDTO = {
      id,
      name,
      email: emailOf(name),
      createdAt: NOW.toISOString(),
      locale: 'pt-BR',
    };
    directory.add(summary);
  });

  ASSIGNMENTS.forEach(([accountId, roleId], index) => {
    const assignment = AccountRole.create({
      id: `00000000-0000-4000-8000-0000000002${String(index).padStart(2, '0')}`,
      accountId,
      roleId,
      assignedAt: NOW,
      assignedBy: null,
    });
    accountRoles.items.set(assignment.id, assignment);
  });

  return { roles, accountRoles, changes, clubDefaults, directory, transactions, now: NOW };
}

export type AccessScenario = ReturnType<typeof buildAccessScenario>;
