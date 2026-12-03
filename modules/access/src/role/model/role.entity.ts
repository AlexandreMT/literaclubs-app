import { Entity, EntityProps, Id, Result, sortByCatalog, type PlatformPermission } from '@literaclubs/shared';
import { AccessErrors } from '../../access.errors';
import type { RoleRefDTO } from '../dto';
import { RoleDescription } from './role-description.vo';
import { RoleName } from './role-name.vo';
import { RolePolicy } from './role-policy.service';
import { SYSTEM_ROLE_DEFAULTS, type SystemRoleKey } from './system-role.constant';

export interface RoleProps extends EntityProps {
  key: SystemRoleKey | null;
  name: string;
  description: string;
  permissions: PlatformPermission[];
  version: number;
  updatedBy: string | null;
}

export interface RoleDraft {
  name: unknown;
  description: unknown;
  permissions: unknown;
}

const textOf = (value: unknown): string => (typeof value === 'string' ? value : '');

export class Role extends Entity<Role, RoleProps> {
  private constructor(props: RoleProps) {
    super(props);
  }

  static create(props: RoleProps): Role {
    const result = Role.tryCreate(props);
    result.validator.throwsIfFailed();
    return result.instance;
  }

  static tryCreate(props: RoleProps): Result<Role> {
    const id = Id.tryCreate(props.id);
    const name = RoleName.tryCreate(props.name);
    const description = RoleDescription.tryCreate(props.description);
    const permissions = RolePolicy.validatePermissions(props.key, props.permissions);
    const version =
      Number.isInteger(props.version) && props.version > 0
        ? Result.ok(props.version)
        : Result.fail<number>(AccessErrors.ROLE_VERSION_INVALID);

    const combined = Result.combine([id, name, description, permissions, version]);
    if (combined.isFailure) return Result.fail(combined.errors!);

    return Result.ok(
      new Role({
        ...props,
        id: id.instance.value,
        name: name.instance.value,
        description: description.instance.value,
        permissions: permissions.instance,
        version: version.instance,
      }),
    );
  }

  static createTeamRole(input: {
    id: string;
    name: unknown;
    description: unknown;
    actorId: string;
    now: Date;
  }): Result<Role> {
    return Role.tryCreate({
      id: input.id,
      key: null,
      name: textOf(input.name),
      description: textOf(input.description),
      permissions: [],
      version: 1,
      updatedBy: input.actorId,
      createdAt: input.now,
      updatedAt: input.now,
    });
  }

  static createSystemRole(key: SystemRoleKey, input: { id: string; now: Date }): Result<Role> {
    const defaults = SYSTEM_ROLE_DEFAULTS[key];
    return Role.tryCreate({
      id: input.id,
      key,
      name: defaults.name,
      description: defaults.description,
      permissions: [...defaults.permissions],
      version: 1,
      updatedBy: null,
      createdAt: input.now,
      updatedAt: input.now,
    });
  }

  /** The key for system roles, the id for team roles. */
  get ref(): string {
    return this.props.key ?? this.id;
  }

  get key(): SystemRoleKey | null {
    return this.props.key;
  }

  get name(): string {
    return this.props.name;
  }

  get description(): string {
    return this.props.description;
  }

  get permissions(): PlatformPermission[] {
    return this.props.permissions;
  }

  get version(): number {
    return this.props.version;
  }

  get updatedBy(): string | null {
    return this.props.updatedBy;
  }

  get isSystem(): boolean {
    return this.props.key !== null;
  }

  /** How the role is named to the outside: by ref, with its id, key and current name. */
  toRef(): RoleRefDTO {
    return { ref: this.ref, id: this.id, key: this.key, name: this.name };
  }

  /** The role as the draft would leave it, before anyone applies it: same version and author. */
  withDraft(draft: RoleDraft): Result<Role> {
    return this.cloneWith(Role.draftProps(draft));
  }

  revise(draft: RoleDraft, actorId: string, now: Date): Result<Role> {
    return this.cloneWith({
      ...Role.draftProps(draft),
      version: this.version + 1,
      updatedBy: actorId,
      updatedAt: now,
    });
  }

  /** Catalog sync: adds keys without a person behind the change. */
  grantPermissions(keys: readonly PlatformPermission[], now: Date): Result<Role> {
    return this.cloneWith({
      permissions: sortByCatalog([...this.permissions, ...keys]),
      version: this.version + 1,
      updatedBy: null,
      updatedAt: now,
    });
  }

  /** Bumps the version too, so no save made at the version read before the delete still matches. */
  softDelete(actorId: string, now: Date): Result<Role> {
    if (this.isSystem) return Result.fail(AccessErrors.SYSTEM_ROLE_NOT_DELETABLE);
    return this.cloneWith({ deletedAt: now, version: this.version + 1, updatedBy: actorId, updatedAt: now });
  }

  // Non-string text becomes '' so the name and description VOs answer with their own codes.
  private static draftProps(draft: RoleDraft): Partial<RoleProps> {
    return {
      name: textOf(draft.name),
      description: textOf(draft.description),
      permissions: draft.permissions as PlatformPermission[],
    };
  }
}
