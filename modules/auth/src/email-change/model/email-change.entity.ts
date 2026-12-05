import { Email, Entity, EntityProps, Id, Result } from '@literaclubs/shared';
import { EmailChangeErrors } from './email-change.errors';

export const EMAIL_CHANGE_TTL_MS = 24 * 60 * 60 * 1000;

const INVALID_TOKEN_HASH = 'INVALID_TOKEN_HASH';

export interface EmailChangeProps extends EntityProps {
  userId: string;
  newEmail: string;
  // SHA-256 of the link token; the token itself is never stored
  tokenHash: string;
  expiresAt: Date;
  confirmedAt?: Date;
}

export interface StartEmailChangeProps {
  id: string;
  userId: string;
  newEmail: string;
  tokenHash: string;
  now: Date;
}

export class EmailChange extends Entity<EmailChange, EmailChangeProps> {
  private constructor(props: EmailChangeProps) {
    super(props);
  }

  static create(props: EmailChangeProps): EmailChange {
    const result = EmailChange.tryCreate(props);
    result.validator.throwsIfFailed();
    return result.instance;
  }

  static tryCreate(props: EmailChangeProps): Result<EmailChange> {
    const id = Id.tryCreate(props.id!);
    const userId = Id.tryCreate(props.userId);
    const newEmail = Email.tryCreate(props.newEmail);
    const tokenHash =
      typeof props.tokenHash === 'string' && props.tokenHash !== ''
        ? Result.ok(props.tokenHash)
        : Result.fail<string>(INVALID_TOKEN_HASH);

    const combined = Result.combine([id, userId, newEmail, tokenHash]);
    if (combined.isFailure) return Result.fail(combined.errors!);

    return Result.ok(
      new EmailChange({
        ...props,
        id: id.instance.value,
        userId: userId.instance.value,
        newEmail: newEmail.instance.value,
        tokenHash: tokenHash.instance,
      }),
    );
  }

  // A pending request: the link stays usable for 24 h from `now`.
  static start(props: StartEmailChangeProps): Result<EmailChange> {
    return EmailChange.tryCreate({
      id: props.id,
      userId: props.userId,
      newEmail: props.newEmail,
      tokenHash: props.tokenHash,
      createdAt: props.now,
      updatedAt: props.now,
      expiresAt: new Date(props.now.getTime() + EMAIL_CHANGE_TTL_MS),
    });
  }

  isUsable(now: Date): boolean {
    return this.confirmedAt === undefined && this.expiresAt.getTime() > now.getTime();
  }

  confirm(now: Date): Result<EmailChange> {
    if (!this.isUsable(now)) return Result.fail(EmailChangeErrors.EMAIL_CHANGE_LINK_INVALID);
    return this.cloneWith({ confirmedAt: now });
  }

  get userId(): string {
    return this.props.userId;
  }

  get newEmail(): string {
    return this.props.newEmail;
  }

  get tokenHash(): string {
    return this.props.tokenHash;
  }

  get expiresAt(): Date {
    return this.props.expiresAt;
  }

  get confirmedAt(): Date | undefined {
    return this.props.confirmedAt ?? undefined;
  }
}
