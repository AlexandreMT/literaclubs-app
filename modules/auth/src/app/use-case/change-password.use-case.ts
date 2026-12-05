import { MailSenderProvider } from '@literaclubs/notification';
import { Id, Result, StrongPassword, UseCase } from '@literaclubs/shared';
import { Password, PasswordCryptoProvider, PasswordRepository } from '../../password';
import { ProfileRepository } from '../../profile';
import { User, UserErrors, UserRepository } from '../../user';

export const ChangePasswordErrors = {
  ACCOUNT_NOT_FOUND: UserErrors.ACCOUNT_NOT_FOUND,
  INVALID_CURRENT_PASSWORD: 'INVALID_CURRENT_PASSWORD',
  PASSWORD_UNCHANGED: 'PASSWORD_UNCHANGED',
} as const;

export interface ChangePasswordInput {
  userId: string;
  currentPassword: string;
  newPassword: string;
}

export interface ChangePasswordOutput {
  noticeDelivered: boolean;
}

export class ChangePassword implements UseCase<ChangePasswordInput, ChangePasswordOutput> {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly passwordRepository: PasswordRepository,
    private readonly profileRepository: ProfileRepository,
    private readonly passwordCrypto: PasswordCryptoProvider,
    private readonly mailSender: MailSenderProvider,
  ) {}

  async execute(input: ChangePasswordInput): Promise<Result<ChangePasswordOutput>> {
    const user = await this.loadUser(input.userId);
    if (user.isFailure) return Result.fail(user.errors!);
    const current = await this.loadCurrentPassword(user.instance.id);
    if (current.isFailure) return Result.fail(current.errors!);
    const verified = await this.verifyCurrentPassword(input.currentPassword, current.instance.value);
    if (verified.isFailure) return Result.fail(verified.errors!);
    const strong = this.validateNewPassword(input.newPassword);
    if (strong.isFailure) return Result.fail(strong.errors!);
    const changed = await this.ensureChanged(strong.instance.value, current.instance.value);
    if (changed.isFailure) return Result.fail(changed.errors!);
    const hash = await this.passwordCrypto.hash(strong.instance.value);
    if (hash.isFailure) return Result.fail(hash.errors!);
    const entity = this.buildPassword(user.instance.id, hash.instance);
    if (entity.isFailure) return Result.fail(entity.errors!);
    const saved = await this.passwordRepository.create(entity.instance);
    if (saved.isFailure) return Result.fail(saved.errors!);
    return Result.ok({ noticeDelivered: await this.sendNotice(user.instance) });
  }

  private async loadUser(userId: string): Promise<Result<User>> {
    const found = await this.userRepository.findById(userId);
    if (found.isFailure) return Result.fail(found.errors!);
    if (!found.instance) return Result.fail(ChangePasswordErrors.ACCOUNT_NOT_FOUND);
    return Result.ok(found.instance);
  }

  private async loadCurrentPassword(userId: string): Promise<Result<Password>> {
    const found = await this.passwordRepository.findCurrentByUserId(userId);
    if (found.isFailure) return Result.fail(found.errors!);
    if (!found.instance) return Result.fail(ChangePasswordErrors.ACCOUNT_NOT_FOUND);
    return Result.ok(found.instance);
  }

  private async verifyCurrentPassword(candidate: unknown, hash: string): Promise<Result<void>> {
    const plain = typeof candidate === 'string' ? candidate : '';
    // An empty candidate still pays for one compare, then fails; a compare failure never leaks its message.
    const compared = await this.passwordCrypto.compare(plain, hash);
    if (compared.isFailure || !compared.instance || plain === '') {
      return Result.fail(ChangePasswordErrors.INVALID_CURRENT_PASSWORD);
    }
    return Result.ok();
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

  // A failed notice never fails the change: the caller only learns it was not delivered.
  private async sendNotice(user: User): Promise<boolean> {
    const profile = await this.profileRepository.findById(user.id);
    if (profile.isFailure || !profile.instance) return false;
    const sent = await this.mailSender.send({
      to: user.email,
      template: 'passwordChangedNotice',
      params: { name: profile.instance.name },
    });
    return sent.isOk;
  }
}
