import { PLATFORM_PERMISSIONS, type PlatformPermission } from '@literaclubs/shared';

/** The four roles every installation has, in screen order. */
export const SYSTEM_ROLE_KEYS = ['super_admin', 'moderator', 'ops_admin', 'user'] as const;
export type SystemRoleKey = (typeof SYSTEM_ROLE_KEYS)[number];

const MODERATOR_PERMISSIONS: readonly PlatformPermission[] = [
  'reports.review',
  'content.hide',
  'account.warn',
  'account.suspend',
  'club.suspend',
  'links.manage',
];

const OPS_ADMIN_PERMISSIONS: readonly PlatformPermission[] = [
  ...MODERATOR_PERMISSIONS,
  'account.ban',
  'account.view_personal',
  'data_requests.handle',
  'legal_docs.publish',
  'metrics.view',
  'audit.view',
];

/** Seed data for the system roles, in pt-BR as the spec explains. */
export const SYSTEM_ROLE_DEFAULTS: Record<
  SystemRoleKey,
  { name: string; description: string; permissions: readonly PlatformPermission[] }
> = {
  super_admin: {
    name: 'Super admin',
    description: 'Acesso a tudo no painel, inclusive a esta área.',
    permissions: PLATFORM_PERMISSIONS,
  },
  moderator: {
    name: 'Moderação',
    description: 'Cuida das denúncias e do que aparece nos clubes.',
    permissions: MODERATOR_PERMISSIONS,
  },
  ops_admin: {
    name: 'Operações',
    description: 'Atende contas, pedidos de dados e documentos legais.',
    permissions: OPS_ADMIN_PERMISSIONS,
  },
  user: {
    name: 'Pessoa usuária',
    description: 'Toda conta da plataforma. Não abre o painel.',
    permissions: [],
  },
};
