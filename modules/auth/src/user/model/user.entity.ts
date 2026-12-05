import { Email, Entity, EntityProps, Id, Result } from '@literaclubs/shared';

export interface UserProps extends EntityProps {
  email: string;
}

export class User extends Entity<User, UserProps> {
  private constructor(props: UserProps) {
    super(props);
  }

  static create(props: UserProps): User {
    const result = User.tryCreate(props);
    result.validator.throwsIfFailed();
    return result.instance;
  }

  static tryCreate(props: UserProps): Result<User> {
    const id = Id.tryCreate(props.id!);
    const email = Email.tryCreate(props.email);

    const combined = Result.combine([id, email]);
    if (combined.isFailure) return Result.fail(combined.errors!);

    return Result.ok(
      new User({
        ...props,
        id: id.instance.value,
        email: email.instance.value,
      }),
    );
  }

  changeEmail(email: string): Result<User> {
    return this.cloneWith({ email });
  }

  get email(): string {
    return this.props.email;
  }
}
