import { SYSTEM_ROLE_KEYS, type RoleRefDTO } from '../../role';

/** Screen order for roles: system roles in their fixed order, then team roles by name. */
export class RoleOrder {
  static compare(left: Pick<RoleRefDTO, 'key' | 'name'>, right: Pick<RoleRefDTO, 'key' | 'name'>): number {
    return RoleOrder.rank(left) - RoleOrder.rank(right) || left.name.localeCompare(right.name, 'pt-BR');
  }

  private static rank(role: Pick<RoleRefDTO, 'key'>): number {
    return role.key ? SYSTEM_ROLE_KEYS.indexOf(role.key) : SYSTEM_ROLE_KEYS.length;
  }
}
