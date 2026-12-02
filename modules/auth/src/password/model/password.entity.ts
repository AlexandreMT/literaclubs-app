import { Entity, EntityProps, HashPassword, Id, Result } from '@literaclubs/shared';

export interface PasswordProps extends EntityProps {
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
    const value = HashPassword.tryCreate(props.value);

    const combined = Result.combine([id, value]);
    if (combined.isFailure) return Result.fail(combined.errors!);

    return Result.ok(new Password({ ...props, id: id.instance.value, value: value.instance.value }));
  }

  get value(): string {
    return this.props.value;
  }
}
