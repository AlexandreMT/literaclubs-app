import type { Role } from '../../role';
import {
  AccessEffectCalculator,
  type AccountEffect,
  type Assignment,
  type ConfirmationNeed,
} from './access-effect.service';
import { RoleChangeEffect, type RoleWorld } from './role-change-effect.service';

export type AssignmentChangeOutcome = { effect: AccountEffect; confirmation: ConfirmationNeed };

/**
 * What one person gains or loses when roles are given to or taken from them, counted across all of their roles, and
 * whether that asks for confirmation (a guarded permission gained or lost, not one another role keeps).
 */
export class AssignmentChangeEffect {
  static assigning(world: RoleWorld, accountId: string, roles: readonly Role[]): AssignmentChangeOutcome {
    const added = roles.map((role) => ({ accountId, roleId: role.id }));
    return AssignmentChangeEffect.measure(world, accountId, [...world.assignments, ...added]);
  }

  static unassigning(world: RoleWorld, accountId: string, role: Role): AssignmentChangeOutcome {
    const remaining = world.assignments.filter(
      (assignment) => assignment.accountId !== accountId || assignment.roleId !== role.id,
    );
    return AssignmentChangeEffect.measure(world, accountId, remaining);
  }

  private static measure(
    world: RoleWorld,
    accountId: string,
    assignmentsAfter: readonly Assignment[],
  ): AssignmentChangeOutcome {
    const own = (assignments: readonly Assignment[]): Assignment[] =>
      assignments.filter((assignment) => assignment.accountId === accountId);
    const before = RoleChangeEffect.scenarioOf(world.roles, own(world.assignments));
    const after = RoleChangeEffect.scenarioOf(world.roles, own(assignmentsAfter));
    const effect = AccessEffectCalculator.compare(before, after)[0] ?? {
      accountId,
      before: [],
      after: [],
      gains: [],
      losses: [],
    };
    return { effect, confirmation: AccessEffectCalculator.confirmationFor([effect]) };
  }
}
