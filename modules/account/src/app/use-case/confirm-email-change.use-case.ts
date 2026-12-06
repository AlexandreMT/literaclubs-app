import { Result, TransactionManager, UseCase } from '@literaclubs/shared';
import { EmailChange, EmailChangeErrors, EmailChangeRepository, SecureTokenProvider } from '../../email-change';
import { User, UserErrors, UserRepository } from '../../user';

export const ConfirmEmailChangeErrors = {
  EMAIL_CHANGE_LINK_INVALID: EmailChangeErrors.EMAIL_CHANGE_LINK_INVALID,
  EMAIL_ALREADY_IN_USE: UserErrors.EMAIL_ALREADY_IN_USE,
} as const;

export type ConfirmEmailChangeInput = { token: string };
export type ConfirmEmailChangeOutput = { userId: string };

export class ConfirmEmailChange implements UseCase<ConfirmEmailChangeInput, ConfirmEmailChangeOutput> {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly emailChangeRepository: EmailChangeRepository,
    private readonly secureToken: SecureTokenProvider,
    private readonly transactionManager: TransactionManager,
  ) {}

  async execute(input: ConfirmEmailChangeInput): Promise<Result<ConfirmEmailChangeOutput>> {
    const now = new Date();
    const change = await this.loadUsableChange(input?.token, now);
    if (change.isFailure) return Result.fail(change.errors!);
    const user = await this.loadUser(change.instance.userId);
    if (user.isFailure) return Result.fail(user.errors!);
    const available = await this.ensureAvailable(user.instance, change.instance.newEmail);
    if (available.isFailure) return Result.fail(available.errors!);
    const moved = user.instance.changeEmail(change.instance.newEmail);
    if (moved.isFailure) return Result.fail(moved.errors!);
    const confirmed = change.instance.confirm(now);
    if (confirmed.isFailure) return Result.fail(confirmed.errors!);

    const persisted = await this.persist(moved.instance, confirmed.instance, now);
    if (persisted.isFailure) return Result.fail(persisted.errors!);
    return Result.ok({ userId: moved.instance.id });
  }

  // Missing, expired, confirmed and superseded links all look the same to the caller.
  private async loadUsableChange(token: unknown, now: Date): Promise<Result<EmailChange>> {
    if (typeof token !== 'string' || token === '')
      return Result.fail(ConfirmEmailChangeErrors.EMAIL_CHANGE_LINK_INVALID);
    const hash = await this.secureToken.hash(token);
    if (hash.isFailure) return Result.fail(hash.errors!);
    const found = await this.emailChangeRepository.findByTokenHash(hash.instance);
    if (found.isFailure) return Result.fail(found.errors!);
    if (!found.instance || !found.instance.isUsable(now)) {
      return Result.fail(ConfirmEmailChangeErrors.EMAIL_CHANGE_LINK_INVALID);
    }
    return Result.ok(found.instance);
  }

  private async loadUser(userId: string): Promise<Result<User>> {
    const found = await this.userRepository.findById(userId);
    if (found.isFailure) return Result.fail(found.errors!);
    if (!found.instance) return Result.fail(ConfirmEmailChangeErrors.EMAIL_CHANGE_LINK_INVALID);
    return Result.ok(found.instance);
  }

  private async ensureAvailable(user: User, email: string): Promise<Result<void>> {
    const holder = await this.userRepository.findByEmail(email);
    if (holder.isFailure) return Result.fail(holder.errors!);
    if (holder.instance && holder.instance.id !== user.id)
      return Result.fail(ConfirmEmailChangeErrors.EMAIL_ALREADY_IN_USE);
    return Result.ok();
  }

  // A failed write throws inside the transaction so every write rolls back.
  private persist(user: User, change: EmailChange, now: Date): Promise<Result<void>> {
    return Result.tryAsync(() =>
      this.transactionManager.runInTransaction(async (tx) => {
        (await this.userRepository.update(user, tx)).validator.throwsIfFailed();
        (await this.emailChangeRepository.update(change, tx)).validator.throwsIfFailed();
        (await this.emailChangeRepository.expirePendingByUserId(user.id, now, tx)).validator.throwsIfFailed();
      }),
    );
  }
}
