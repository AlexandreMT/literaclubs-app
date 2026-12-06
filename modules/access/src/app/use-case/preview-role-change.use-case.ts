import type { AccountDirectoryQuery, AccountSummaryDTO } from '@literaclubs/account';
import { Result, type UseCase } from '@literaclubs/shared';
import type { AccountRoleRepository } from '../../account-role';
import type { Role, RoleRepository } from '../../role';
import type { RoleChangePreviewDTO, RoleDraftInput } from '../dto';
import { RoleChangeEffect, RoleChangePolicy, type RoleChangeOutcome, type RoleWorld } from '../service';

export interface PreviewRoleChangeInput {
  roleRef: string;
  expectedVersion: unknown;
  draft: RoleDraftInput;
}

export type PreviewRoleChangeOutput = RoleChangePreviewDTO;

/** What a draft would change, person by person, without storing anything. */
export class PreviewRoleChange implements UseCase<PreviewRoleChangeInput, PreviewRoleChangeOutput> {
  constructor(
    private readonly roles: RoleRepository,
    private readonly assignments: AccountRoleRepository,
    private readonly directory: AccountDirectoryQuery,
  ) {}

  async execute(input: PreviewRoleChangeInput): Promise<Result<PreviewRoleChangeOutput>> {
    const role = await this.loadRole(input.roleRef);
    if (role.isFailure) return Result.fail(role.errors!);
    const version = RoleChangePolicy.ensureVersion(role.instance, input.expectedVersion);
    if (version.isFailure) return Result.fail(version.errors!);
    const next = role.instance.withDraft(input.draft);
    if (next.isFailure) return Result.fail(next.errors!);

    const world = await this.loadWorld();
    if (world.isFailure) return Result.fail(world.errors!);
    const outcome = RoleChangeEffect.measure(world.instance, role.instance, next.instance);
    const accounts = await this.loadAccounts(outcome);
    if (accounts.isFailure) return Result.fail(accounts.errors!);
    return Result.ok(RoleChangeEffect.preview(world.instance, role.instance, outcome, accounts.instance));
  }

  private async loadRole(ref: string): Promise<Result<Role>> {
    return RoleChangePolicy.found(await this.roles.findByRef(ref));
  }

  private async loadWorld(): Promise<Result<RoleWorld>> {
    return RoleChangeEffect.worldOf(await this.roles.findActive(), await this.assignments.findAll());
  }

  private loadAccounts(outcome: RoleChangeOutcome): Promise<Result<AccountSummaryDTO[]>> {
    return this.directory.findByIds(outcome.effects.map((effect) => effect.accountId));
  }
}
