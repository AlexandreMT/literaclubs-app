import { Entity, EntityProps, Id, Result } from '@literaclubs/shared';

export interface GoalSettingsProps extends EntityProps {
  accountId: string;
  goalsEnabled: boolean;
  updatedAt: Date;
}

/** Per-account gamification preference controlling whether personal reading goals are enabled. */
export class GoalSettings extends Entity<GoalSettings, GoalSettingsProps> {
  private constructor(props: GoalSettingsProps) {
    super(props);
  }

  static create(props: GoalSettingsProps): GoalSettings {
    const result = GoalSettings.tryCreate(props);
    result.validator.throwsIfFailed();
    return result.instance;
  }

  static tryCreate(props: GoalSettingsProps): Result<GoalSettings> {
    const accountId = props.accountId ? Id.tryCreate(props.accountId) : Result.fail<Id>('INVALID_ID');
    if (accountId.isFailure) {
      return Result.fail(accountId.errors!);
    }

    const normalizedAccountId = accountId.instance.value;
    return Result.ok(
      new GoalSettings({
        ...props,
        id: normalizedAccountId,
        accountId: normalizedAccountId,
      }),
    );
  }

  static defaultFor(accountId: string, now: Date): GoalSettings {
    return GoalSettings.create({
      accountId,
      goalsEnabled: true,
      updatedAt: now,
    });
  }

  get accountId(): string {
    return this.props.accountId;
  }

  get goalsEnabled(): boolean {
    return this.props.goalsEnabled;
  }

  setGoalsEnabled(goalsEnabled: boolean, now: Date): Result<GoalSettings> {
    return this.cloneWith({ goalsEnabled, updatedAt: now });
  }
}
