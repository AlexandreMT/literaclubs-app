import type { MailSenderProvider } from '@literaclubs/notification';
import {
  type AppLocaleCode,
  type DomainEventPublisher,
  Email,
  EmailErrors,
  Id,
  Result,
  UseCase,
} from '@literaclubs/shared';
import { EmailChange, EmailChangeRepository, SecureTokenProvider } from '../../email-change';
import { PasswordCryptoProvider, PasswordRepository } from '../../password';
import { ProfileRepository } from '../../profile';
import { User, UserErrors, UserRepository } from '../../user';
import { ACCOUNT_MAIL_TEMPLATES } from '../account-mail-template.constant';
import { ACCOUNT_EMAIL_CHANGE_REQUESTED_EVENT } from '../event';
import { VerifyCurrentPassword } from './verify-current-password.use-case';

export const RequestEmailChangeErrors = {
  ACCOUNT_NOT_FOUND: UserErrors.ACCOUNT_NOT_FOUND,
  INVALID_CURRENT_PASSWORD: 'INVALID_CURRENT_PASSWORD',
  ...EmailErrors,
  EMAIL_UNCHANGED: 'EMAIL_UNCHANGED',
  MAIL_DELIVERY_FAILED: 'MAIL_DELIVERY_FAILED',
} as const;

export type RequestEmailChangeInput = {
  userId: string;
  newEmail: string;
  currentPassword: string;
  confirmationUrl: string;
};

// The answer never depends on whether the new address has an account: both paths answer ok().
export class RequestEmailChange implements UseCase<RequestEmailChangeInput, void> {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly passwordRepository: PasswordRepository,
    private readonly profileRepository: ProfileRepository,
    private readonly emailChangeRepository: EmailChangeRepository,
    private readonly passwordCrypto: PasswordCryptoProvider,
    private readonly secureToken: SecureTokenProvider,
    private readonly mailSender: MailSenderProvider,
    private readonly eventPublisher: DomainEventPublisher,
  ) {}

  async execute(input: RequestEmailChangeInput): Promise<Result<void>> {
    const user = await this.loadUser(input.userId);
    if (user.isFailure) return Result.fail(user.errors!);
    const verified = await new VerifyCurrentPassword(this.passwordRepository, this.passwordCrypto).execute({
      userId: user.instance.id,
      candidate: input.currentPassword,
    });
    if (verified.isFailure) return Result.fail(verified.errors!);
    const email = this.validateEmail(input.newEmail);
    if (email.isFailure) return Result.fail(email.errors!);
    const changed = this.ensureChanged(user.instance, email.instance);
    if (changed.isFailure) return Result.fail(changed.errors!);
    const name = await this.loadName(user.instance.id);
    if (name.isFailure) return Result.fail(name.errors!);

    // Both paths retire the earlier link first, so the answer and its side effects never differ.
    const now = new Date();
    const expired = await this.emailChangeRepository.expirePendingByUserId(user.instance.id, now);
    if (expired.isFailure) return Result.fail(expired.errors!);

    const holder = await this.userRepository.findByEmail(email.instance.value);
    if (holder.isFailure) return Result.fail(holder.errors!);
    if (holder.instance) return this.notifyInUse(user.instance, holder.instance, email.instance, name.instance, now);
    return this.requestChange(user.instance, email.instance, name.instance, input.confirmationUrl, now);
  }

  private async loadUser(userId: string): Promise<Result<User>> {
    const found = await this.userRepository.findById(userId);
    if (found.isFailure) return Result.fail(found.errors!);
    if (!found.instance) return Result.fail(RequestEmailChangeErrors.ACCOUNT_NOT_FOUND);
    return Result.ok(found.instance);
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

  // No row and no link: best-effort notices go through the domain event listener.
  private async notifyInUse(user: User, holder: User, email: Email, name: string, now: Date): Promise<Result<void>> {
    await this.eventPublisher.publish({
      name: ACCOUNT_EMAIL_CHANGE_REQUESTED_EVENT,
      occurredAt: now,
      payload: {
        kind: 'in_use',
        userId: user.id,
        currentEmail: user.email,
        targetEmail: email.value,
        maskedNewEmail: email.masked,
        name,
        locale: user.locale,
        targetLocale: holder.locale,
      },
    });
    return Result.ok();
  }

  private async requestChange(
    user: User,
    email: Email,
    name: string,
    confirmationUrl: string,
    now: Date,
  ): Promise<Result<void>> {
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
    const link = await this.sendLink(email, name, this.buildLink(confirmationUrl, token.instance.token), user.locale);
    if (link.isFailure) return Result.fail(link.errors!);
    await this.eventPublisher.publish({
      name: ACCOUNT_EMAIL_CHANGE_REQUESTED_EVENT,
      occurredAt: now,
      payload: {
        kind: 'pending',
        userId: user.id,
        currentEmail: user.email,
        maskedNewEmail: email.masked,
        name,
        locale: user.locale,
      },
    });
    return Result.ok();
  }

  private buildLink(confirmationUrl: string, token: string): string {
    return `${confirmationUrl}?token=${encodeURIComponent(token)}`;
  }

  private async sendLink(email: Email, name: string, link: string, locale: AppLocaleCode): Promise<Result<void>> {
    const sent = await this.mailSender.send({
      to: email.value,
      template: ACCOUNT_MAIL_TEMPLATES.EMAIL_CHANGE_CONFIRMATION,
      locale,
      params: { name, link },
    });
    if (sent.isFailure) return Result.fail(RequestEmailChangeErrors.MAIL_DELIVERY_FAILED);
    return Result.ok();
  }
}
