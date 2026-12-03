import type { AccountDirectoryQuery, AccountSummaryDTO } from '@literaclubs/auth';
import { Result, type UseCase } from '@literaclubs/shared';
import { AccessErrors } from '../../access.errors';
import { RolePolicy } from '../../role';
import type { TeamAssignmentDTO, TeamMemberDTO, TeamRoleLock } from '../dto';
import type { TeamQuery } from '../provider';
import { ActorLookup, RoleOrder } from '../service';

export interface ListTeamInput {
  /** The person looking, whose own locked role cannot be removed. */
  actorId: string;
  /** Name or e-mail of someone on the team; blank or missing lists everyone. */
  search?: unknown;
}

/** Everyone who holds a role, with each role, who gave it and whether it can be taken away. */
export class ListTeam implements UseCase<ListTeamInput, TeamMemberDTO[]> {
  constructor(
    private readonly team: TeamQuery,
    private readonly directory: AccountDirectoryQuery,
  ) {}

  async execute(input: ListTeamInput): Promise<Result<TeamMemberDTO[]>> {
    const assignments = await this.team.list();
    if (assignments.isFailure) return Result.fail(assignments.errors!);
    const accounts = await this.accountsOf(assignments.instance, input.search);
    if (accounts.isFailure) return Result.fail(accounts.errors!);
    const actors = await ActorLookup.load(
      this.directory,
      assignments.instance.map((assignment) => assignment.assignedById),
    );
    if (actors.isFailure) return Result.fail(actors.errors!);

    const locks = this.locksOf(assignments.instance, input.actorId);
    return Result.ok(
      accounts.instance.map((account) => this.toMember(account, assignments.instance, actors.instance, locks)),
    );
  }

  /** The team's accounts by name; a search narrows them but never the assignments the locks are counted on. */
  private async accountsOf(
    assignments: readonly TeamAssignmentDTO[],
    search: unknown,
  ): Promise<Result<AccountSummaryDTO[]>> {
    const ids = [...new Set(assignments.map((assignment) => assignment.accountId))];
    const term = typeof search === 'string' ? search.trim() : '';
    const found = term === '' ? await this.directory.findByIds(ids) : await this.directory.searchAmong(ids, term);
    if (found.isFailure) return Result.fail(found.errors!);
    return Result.ok([...found.instance].sort((left, right) => left.name.localeCompare(right.name, 'pt-BR')));
  }

  /** Lock of each assignment (`accountId:roleId`), counted over the whole team. */
  private locksOf(assignments: readonly TeamAssignmentDTO[], actorId: string): Map<string, TeamRoleLock> {
    const holders = new Map<string, number>();
    for (const { role } of assignments) holders.set(role.id, (holders.get(role.id) ?? 0) + 1);
    const locks = new Map<string, TeamRoleLock>();
    for (const { accountId, role } of assignments) {
      if (!RolePolicy.isLocked(role.key)) continue;
      if (accountId === actorId.toLowerCase())
        locks.set(`${accountId}:${role.id}`, AccessErrors.CANNOT_REMOVE_OWN_SUPER_ADMIN);
      else if (holders.get(role.id) === 1) locks.set(`${accountId}:${role.id}`, AccessErrors.LAST_SUPER_ADMIN);
    }
    return locks;
  }

  private toMember(
    account: AccountSummaryDTO,
    assignments: readonly TeamAssignmentDTO[],
    actors: ActorLookup,
    locks: ReadonlyMap<string, TeamRoleLock>,
  ): TeamMemberDTO {
    const own = assignments
      .filter((assignment) => assignment.accountId === account.id)
      .sort((left, right) => RoleOrder.compare(left.role, right.role));
    return {
      account,
      roles: own.map((assignment) => ({
        role: assignment.role,
        assignedAt: assignment.assignedAt,
        assignedBy: actors.of(assignment.assignedById),
        lock: locks.get(`${account.id}:${assignment.role.id}`) ?? null,
      })),
    };
  }
}
