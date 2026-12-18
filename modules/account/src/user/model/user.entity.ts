import {
  AppLocale,
  type AppLocaleCode,
  DEFAULT_APP_LOCALE,
  Email,
  Entity,
  EntityProps,
  Id,
  Result,
} from '@literaclubs/shared';

export interface UserProps extends EntityProps {
  email: string;
  locale?: string;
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
    const locale =
      props.locale === undefined ? Result.ok(AppLocale.create(DEFAULT_APP_LOCALE)) : AppLocale.tryCreate(props.locale);

    const combined = Result.combine([id, email, locale]);
    if (combined.isFailure) return Result.fail(combined.errors!);

    return Result.ok(
      new User({
        ...props,
        id: id.instance.value,
        email: email.instance.value,
        locale: locale.instance.value,
      }),
    );
  }

  changeEmail(email: string): Result<User> {
    return this.cloneWith({ email });
  }

  changeLocale(locale: string): Result<User> {
    const parsed = AppLocale.tryCreate(locale);
    if (parsed.isFailure) return Result.fail(parsed.errors!);
    return this.cloneWith({ locale: parsed.instance.value });
  }

  get email(): string {
    return this.props.email;
  }

  get locale(): AppLocaleCode {
    return (this.props.locale ?? DEFAULT_APP_LOCALE) as AppLocaleCode;
  }
}
