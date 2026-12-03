import type { AccessChangeRecord } from '../../access-change';
import type { Role } from '../../role';

export type RoleChangeAuthor = { actorId: string; reason?: unknown; now: Date };

/** What `access_change` keeps about each change to a role: the fields a person edits, plus the version. */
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

  private static entry(
    action: AccessChangeRecord['action'],
    role: Role,
    author: RoleChangeAuthor,
    changes: AccessChangeRecord['changes'],
  ): AccessChangeRecord {
    return { actorId: author.actorId, action, targetId: role.id, changes, reason: author.reason, now: author.now };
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
