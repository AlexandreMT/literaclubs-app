import { MailSenderProvider } from '@literaclubs/notification';
import { Email, Id, Result, UseCase } from '@literaclubs/shared';
import { EmailChange, EmailChangeRepository, SecureTokenProvider } from '../../email-change';
import { PasswordCryptoProvider, PasswordRepository } from '../../password';
import { ProfileRepository } from '../../profile';
import { User, UserErrors, UserRepository } from '../../user';

export const RequestEmailChangeErrors = {
  ACCOUNT_NOT_FOUND: UserErrors.ACCOUNT_NOT_FOUND,
  INVALID_CURRENT_PASSWORD: 'INVALID_CURRENT_PASSWORD',
  INVALID_EMAIL: 'INVALID_EMAIL',
  EMAIL_UNCHANGED: 'EMAIL_UNCHANGED',
  MAIL_DELIVERY_FAILED: 'MAIL_DELIVERY_FAILED',
} as const;

export type RequestEmailChangeInput = {
  userId: string;
  newEmail: string;
  currentPassword: string;
  confirmationUrl: string;
};

export type RequestEmailChangeOutput = { noticeDelivered: boolean };

// The answer never depends on whether the new address has an account: both paths answer ok({ noticeDelivered }).
export class RequestEmailChange implements UseCase<RequestEmailChangeInput, RequestEmailChangeOutput> {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly passwordRepository: PasswordRepository,
    private readonly profileRepository: ProfileRepository,
    private readonly emailChangeRepository: EmailChangeRepository,
    private readonly passwordCrypto: PasswordCryptoProvider,
    private readonly secureToken: SecureTokenProvider,
    private readonly mailSender: MailSenderProvider,
  ) {}

  async execute(input: RequestEmailChangeInput): Promise<Result<RequestEmailChangeOutput>> {
    const user = await this.loadUser(input.userId);
    if (user.isFailure) return Result.fail(user.errors!);
    const verified = await this.verifyCurrentPassword(user.instance.id, input.currentPassword);
    if (verified.isFailure) return Result.fail(verified.errors!);
    const email = this.validateEmail(input.newEmail);
    if (email.isFailure) return Result.fail(email.errors!);
    const changed = this.ensureChanged(user.instance, email.instance);
    if (changed.isFailure) return Result.fail(changed.errors!);
    const name = await this.loadName(user.instance.id);
    if (name.isFailure) return Result.fail(name.errors!);

    const holder = await this.userRepository.findByEmail(email.instance.value);
    if (holder.isFailure) return Result.fail(holder.errors!);
    if (holder.instance) return this.notifyInUse(email.instance);
    return this.requestChange(user.instance, email.instance, name.instance, input.confirmationUrl);
  }

  private async loadUser(userId: string): Promise<Result<User>> {
    const found = await this.userRepository.findById(userId);
    if (found.isFailure) return Result.fail(found.errors!);
    if (!found.instance) return Result.fail(RequestEmailChangeErrors.ACCOUNT_NOT_FOUND);
    return Result.ok(found.instance);
  }

  private async verifyCurrentPassword(userId: string, candidate: unknown): Promise<Result<void>> {
    const current = await this.passwordRepository.findCurrentByUserId(userId);
    if (current.isFailure) return Result.fail(current.errors!);
    if (!current.instance) return Result.fail(RequestEmailChangeErrors.ACCOUNT_NOT_FOUND);
    const plain = typeof candidate === 'string' ? candidate : '';
    // An empty candidate still pays for one compare, then fails; a compare failure never leaks its message.
    const compared = await this.passwordCrypto.compare(plain, current.instance.value);
    if (compared.isFailure || !compared.instance || plain === '') {
      return Result.fail(RequestEmailChangeErrors.INVALID_CURRENT_PASSWORD);
    }
    return Result.ok();
  }

  private validateEmail(value: unknown): Result<Email> {
    return Email.tryCreate(typeof value === 'string' ? value : '');
  }

  private ensureChanged(user: User, email: Email): Result<void> {
    if (user.email === email.value) return Result.fail(RequestEmailChangeErrors.EMAIL_UNCHANGED);
    return Result.ok();
  }

  private async loadName(userId: string): Promise<Result<string>> {
    const profile = await this.profileRepository.findById(userId);
    if (profile.isFailure) return Result.fail(profile.errors!);
    if (!profile.instance) return Result.fail(RequestEmailChangeErrors.ACCOUNT_NOT_FOUND);
    return Result.ok(profile.instance.name);
  }

  // No row and no link: the owner of that address only hears that someone tried it.
  private async notifyInUse(email: Email): Promise<Result<RequestEmailChangeOutput>> {
    const sent = await this.mailSender.send({ to: email.value, template: 'emailInUseNotice', params: {} });
    return Result.ok({ noticeDelivered: sent.isOk });
  }

  private async requestChange(
    user: User,
    email: Email,
    name: string,
    confirmationUrl: string,
  ): Promise<Result<RequestEmailChangeOutput>> {
    const now = new Date();
    const expired = await this.emailChangeRepository.expirePendingByUserId(user.id, now);
    if (expired.isFailure) return Result.fail(expired.errors!);
    const token = await this.secureToken.generate();
    if (token.isFailure) return Result.fail(token.errors!);
    const change = EmailChange.start({
      id: Id.createUUID(),
      userId: user.id,
      newEmail: email.value,
      tokenHash: token.instance.hash,
      now,
    });
    if (change.isFailure) return Result.fail(change.errors!);
    const saved = await this.emailChangeRepository.create(change.instance);
    if (saved.isFailure) return Result.fail(saved.errors!);
    const link = await this.sendLink(email, name, this.buildLink(confirmationUrl, token.instance.token));
    if (link.isFailure) return Result.fail(link.errors!);
    return Result.ok({ noticeDelivered: await this.sendNotice(user, email, name) });
  }

  private buildLink(confirmationUrl: string, token: string): string {
    return `${confirmationUrl}?token=${encodeURIComponent(token)}`;
  }

  private async sendLink(email: Email, name: string, link: string): Promise<Result<void>> {
    const sent = await this.mailSender.send({
      to: email.value,
      template: 'emailChangeConfirmation',
      params: { name, link },
    });
    if (sent.isFailure) return Result.fail(RequestEmailChangeErrors.MAIL_DELIVERY_FAILED);
    return Result.ok();
  }

  // A failed notice never fails the request: the caller only learns it was not delivered.
  private async sendNotice(user: User, email: Email, name: string): Promise<boolean> {
    const sent = await this.mailSender.send({
      to: user.email,
      template: 'emailChangeNotice',
      params: { name, maskedEmail: email.masked },
    });
    return sent.isOk;
  }
}
