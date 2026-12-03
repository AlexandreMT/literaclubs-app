import { Entity, EntityProps, Id, Result } from '@literaclubs/shared';

export interface AccountRoleProps extends EntityProps {
  accountId: string;
  roleId: string;
  assignedAt: Date;
  /** The person who assigned the role; null when the system did. */
  assignedBy: string | null;
}

export class AccountRole extends Entity<AccountRole, AccountRoleProps> {
  private constructor(props: AccountRoleProps) {
    super(props);
  }

  static create(props: AccountRoleProps): AccountRole {
    const result = AccountRole.tryCreate(props);
    result.validator.throwsIfFailed();
    return result.instance;
  }

  static tryCreate(props: AccountRoleProps): Result<AccountRole> {
    const id = Id.tryCreate(props.id);
    const accountId = Id.tryCreate(props.accountId);
    const roleId = Id.tryCreate(props.roleId);
    const assignedBy = AccountRole.assignerOf(props.assignedBy);

    const combined = Result.combine([id, accountId, roleId, assignedBy]);
    if (combined.isFailure) return Result.fail(combined.errors!);

    return Result.ok(
      new AccountRole({
        ...props,
        id: id.instance.value,
        accountId: accountId.instance.value,
        roleId: roleId.instance.value,
        assignedBy: assignedBy.instance,
      }),
    );
  }

  private static assignerOf(assignedBy: string | null): Result<string | null> {
    if (assignedBy === null) return Result.ok<string | null>(null);
    const id = Id.tryCreate(assignedBy);
    return id.isFailure ? Result.fail(id.errors) : Result.ok<string | null>(id.instance.value);
  }

  get accountId(): string {
    return this.props.accountId;
  }

  get roleId(): string {
    return this.props.roleId;
  }

  get assignedAt(): Date {
    return this.props.assignedAt;
  }

  get assignedBy(): string | null {
    return this.props.assignedBy;
  }
}
