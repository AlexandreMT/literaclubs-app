import {
  type DomainEventPublisher,
  Id,
  Result,
  StrongPassword,
  StrongPasswordErrors,
  TimeZone,
  UseCase,
} from '@literaclubs/shared';
import { Password, PasswordCryptoProvider, PasswordRepository } from '../../password';
import { ProfileRepository } from '../../profile';
import { User, UserErrors, UserRepository } from '../../user';
import { ACCOUNT_PASSWORD_CHANGED_EVENT } from '../event';
import { VerifyCurrentPassword } from './verify-current-password.use-case';

export const ChangePasswordErrors = {
  ACCOUNT_NOT_FOUND: UserErrors.ACCOUNT_NOT_FOUND,
  INVALID_CURRENT_PASSWORD: 'INVALID_CURRENT_PASSWORD',
  PASSWORD_UNCHANGED: 'PASSWORD_UNCHANGED',
  ...StrongPasswordErrors,
} as const;

export interface ChangePasswordInput {
  userId: string;
  currentPassword: string;
  newPassword: string;
  timeZone?: string;
}

export class ChangePassword implements UseCase<ChangePasswordInput, void> {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly passwordRepository: PasswordRepository,
    private readonly profileRepository: ProfileRepository,
    private readonly passwordCrypto: PasswordCryptoProvider,
    private readonly eventPublisher: DomainEventPublisher,
  ) {}

  async execute(input: ChangePasswordInput): Promise<Result<void>> {
    const user = await this.loadUser(input.userId);
    if (user.isFailure) return Result.fail(user.errors!);
    const verified = await new VerifyCurrentPassword(this.passwordRepository, this.passwordCrypto).execute({
      userId: user.instance.id,
      candidate: input.currentPassword,
    });
    if (verified.isFailure) return Result.fail(verified.errors!);
    const strong = this.validateNewPassword(input.newPassword);
    if (strong.isFailure) return Result.fail(strong.errors!);
    const changed = await this.ensureChanged(strong.instance.value, verified.instance);
    if (changed.isFailure) return Result.fail(changed.errors!);
    const hash = await this.passwordCrypto.hash(strong.instance.value);
    if (hash.isFailure) return Result.fail(hash.errors!);
    const entity = this.buildPassword(user.instance.id, hash.instance);
    if (entity.isFailure) return Result.fail(entity.errors!);
    const saved = await this.passwordRepository.create(entity.instance);
    if (saved.isFailure) return Result.fail(saved.errors!);
    await this.publishPasswordChanged(user.instance, input.timeZone);
    return Result.ok();
  }

  private async loadUser(userId: string): Promise<Result<User>> {
    const found = await this.userRepository.findById(userId);
    if (found.isFailure) return Result.fail(found.errors!);
    if (!found.instance) return Result.fail(ChangePasswordErrors.ACCOUNT_NOT_FOUND);
    return Result.ok(found.instance);
  }

  private validateNewPassword(value: unknown): Result<StrongPassword> {
    return StrongPassword.tryCreate(typeof value === 'string' ? value : '');
  }

  private async ensureChanged(newPassword: string, currentHash: string): Promise<Result<void>> {
    const compared = await this.passwordCrypto.compare(newPassword, currentHash);
    if (compared.isFailure) return Result.fail(compared.errors!);
    if (compared.instance) return Result.fail(ChangePasswordErrors.PASSWORD_UNCHANGED);
    return Result.ok();
  }

  private buildPassword(userId: string, hash: string): Result<Password> {
    return Password.tryCreate({ id: Id.createUUID(), userId, value: hash });
  }

  private async publishPasswordChanged(user: User, rawTimeZone?: string): Promise<void> {
    const profile = await this.profileRepository.findById(user.id);
    // The event carries the profile name; without a profile the best-effort notice is skipped, never the change.
    if (profile.isFailure || !profile.instance) return;
    const parsedZone = typeof rawTimeZone === 'string' ? TimeZone.tryCreate(rawTimeZone) : undefined;
    const timeZone = parsedZone?.isOk ? parsedZone.instance.value : undefined;
    await this.eventPublisher.publish({
      name: ACCOUNT_PASSWORD_CHANGED_EVENT,
      occurredAt: new Date(),
      payload: {
        userId: user.id,
        email: user.email,
        name: profile.instance.name,
        locale: user.locale,
        timeZone,
      },
    });
  }
}
