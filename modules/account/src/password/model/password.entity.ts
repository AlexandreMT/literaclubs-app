import { Entity, EntityProps, Id, Result } from '@literaclubs/shared';
import { HashPassword } from './hash-password.vo';

export interface PasswordProps extends EntityProps {
  userId: string;
  // bcrypt hash, never the plain password
  value: string;
}

export class Password extends Entity<Password, PasswordProps> {
  private constructor(props: PasswordProps) {
    super(props);
  }

  static create(props: PasswordProps): Password {
    const result = Password.tryCreate(props);
    result.validator.throwsIfFailed();
    return result.instance;
  }

  static tryCreate(props: PasswordProps): Result<Password> {
    const id = Id.tryCreate(props.id!);
    const userId = Id.tryCreate(props.userId);
    const value = HashPassword.tryCreate(props.value);

    const combined = Result.combine([id, userId, value]);
    if (combined.isFailure) return Result.fail(combined.errors!);

    return Result.ok(
      new Password({ ...props, id: id.instance.value, userId: userId.instance.value, value: value.instance.value }),
    );
  }

  get userId(): string {
    return this.props.userId;
  }

  get value(): string {
    return this.props.value;
  }
}
