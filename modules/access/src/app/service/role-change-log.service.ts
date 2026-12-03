import type { AccessChangeRecord } from '../../access-change';
import type { Role } from '../../role';

/** Who made the change; a null actor is the system (the grant command). */
export type RoleChangeAuthor = { actorId: string | null; reason?: unknown; now: Date };

/**
 * What `access_change` keeps about each change to a role (the fields a person edits, plus the version), and about
 * each role given to or taken from a person (logged on the person, naming the role).
 */
export class RoleChangeLog {
  static created(role: Role, author: RoleChangeAuthor): AccessChangeRecord {
    return RoleChangeLog.entry('role.created', role, author, { before: null, after: RoleChangeLog.snapshotOf(role) });
  }

  static updated(before: Role, after: Role, author: RoleChangeAuthor): AccessChangeRecord {
    return RoleChangeLog.entry('role.updated', before, author, {
      before: RoleChangeLog.snapshotOf(before),
      after: RoleChangeLog.snapshotOf(after),
    });
  }

  static deleted(role: Role, holders: readonly string[], author: RoleChangeAuthor): AccessChangeRecord {
    return RoleChangeLog.entry('role.deleted', role, author, {
      before: { ...RoleChangeLog.snapshotOf(role), holders: [...holders] },
      after: null,
    });
  }

  static assigned(role: Role, accountId: string, author: RoleChangeAuthor): AccessChangeRecord {
    return RoleChangeLog.entry('role.assigned', accountId, author, { before: null, after: { role: role.toRef() } });
  }

  static unassigned(role: Role, accountId: string, author: RoleChangeAuthor): AccessChangeRecord {
    return RoleChangeLog.entry('role.unassigned', accountId, author, { before: { role: role.toRef() }, after: null });
  }

  private static entry(
    action: AccessChangeRecord['action'],
    target: Role | string,
    author: RoleChangeAuthor,
    changes: AccessChangeRecord['changes'],
  ): AccessChangeRecord {
    const targetId = typeof target === 'string' ? target : target.id;
    return { actorId: author.actorId, action, targetId, changes, reason: author.reason, now: author.now };
  }

  private static snapshotOf(role: Role): Record<string, unknown> {
    return {
      name: role.name,
      description: role.description,
      permissions: [...role.permissions],
      version: role.version,
    };
  }
}
