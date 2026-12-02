import { Email, Entity, EntityProps, Id, PersonName, Result, Url } from '@literaclubs/shared';

export interface UserProps extends EntityProps {
  name: string;
  email: string;
  avatarUrl?: string;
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
    const name = PersonName.tryCreate(props.name);
    const email = Email.tryCreate(props.email);
    const avatarUrl = props.avatarUrl === undefined ? undefined : Url.tryCreate(props.avatarUrl);

    const combined = Result.combine([id, name, email, ...(avatarUrl ? [avatarUrl] : [])]);
    if (combined.isFailure) return Result.fail(combined.errors!);

    return Result.ok(
      new User({
        ...props,
        id: id.instance.value,
        name: name.instance.value,
        email: email.instance.value,
        avatarUrl: avatarUrl?.instance.value,
      }),
    );
  }

  get name(): string {
    return this.props.name;
  }

  get email(): string {
    return this.props.email;
  }

  get avatarUrl(): string | undefined {
    return this.props.avatarUrl;
  }
}
