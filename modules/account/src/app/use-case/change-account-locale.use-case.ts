import { AppLocaleErrors, Result, UseCase } from '@literaclubs/shared';
import { User, UserErrors, UserRepository } from '../../user';

export const ChangeAccountLocaleErrors = {
  ACCOUNT_NOT_FOUND: UserErrors.ACCOUNT_NOT_FOUND,
  ...AppLocaleErrors,
} as const;

export interface ChangeAccountLocaleInput {
  userId: string;
  locale: string;
}

export class ChangeAccountLocale implements UseCase<ChangeAccountLocaleInput, void> {
  constructor(private readonly userRepository: UserRepository) {}

  async execute(input: ChangeAccountLocaleInput): Promise<Result<void>> {
    const user = await this.loadUser(input.userId);
    if (user.isFailure) return Result.fail(user.errors!);

    const updated = user.instance.changeLocale(input.locale);
    if (updated.isFailure) return Result.fail(updated.errors!);
    if (updated.instance.locale === user.instance.locale) return Result.ok();

    return this.userRepository.update(updated.instance);
  }

  private async loadUser(userId: string): Promise<Result<User>> {
    const found = await this.userRepository.findById(userId);
    if (found.isFailure) return Result.fail(found.errors!);
    if (!found.instance) return Result.fail(ChangeAccountLocaleErrors.ACCOUNT_NOT_FOUND);
    return Result.ok(found.instance);
  }
}
