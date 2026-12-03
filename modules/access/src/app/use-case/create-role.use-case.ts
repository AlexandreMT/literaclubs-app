import { Result, type TransactionManager, type UseCase } from '@literaclubs/shared';
import { AccessChange, type AccessChangeRepository } from '../../access-change';
import { Role, type RoleRefDTO, type RoleRepository } from '../../role';
import { RoleChangeLog } from '../service';

export interface CreateRoleInput {
  id: string;
  actorId: string;
  name: unknown;
  description: unknown;
  now: Date;
}

export type CreateRoleOutput = RoleRefDTO;

/** A new team role starts with a name and a description only; permissions come in through the draft. */
export class CreateRole implements UseCase<CreateRoleInput, CreateRoleOutput> {
  constructor(
    private readonly roles: RoleRepository,
    private readonly changes: AccessChangeRepository,
    private readonly transactions: TransactionManager,
  ) {}

  async execute(input: CreateRoleInput): Promise<Result<CreateRoleOutput>> {
    const role = this.buildRole(input);
    if (role.isFailure) return Result.fail(role.errors!);
    const change = AccessChange.record(RoleChangeLog.created(role.instance, input));
    if (change.isFailure) return Result.fail(change.errors!);

    const persisted = await this.persist(role.instance, change.instance);
    if (persisted.isFailure) return Result.fail(persisted.errors!);
    return Result.ok(role.instance.toRef());
  }

  private buildRole(input: CreateRoleInput): Result<Role> {
    return Role.createTeamRole({
      id: input.id,
      name: input.name,
      description: input.description,
      actorId: input.actorId,
      now: input.now,
    });
  }

  private persist(role: Role, change: AccessChange): Promise<Result<void>> {
    return Result.tryAsync(() =>
      this.transactions.runInTransaction(async (tx) => {
        (await this.roles.create(role, tx)).validator.throwsIfFailed();
        (await this.changes.append(change, tx)).validator.throwsIfFailed();
      }),
    );
  }
}
