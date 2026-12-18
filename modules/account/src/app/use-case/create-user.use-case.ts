import {
  AppLocale,
  type AppLocaleCode,
  AppLocaleErrors,
  DEFAULT_APP_LOCALE,
  Email,
  Id,
  PersonName,
  Result,
  StrongPassword,
  TransactionManager,
  UseCase,
} from '@literaclubs/shared';
import { Password, PasswordCryptoProvider, PasswordRepository } from '../../password';
import { Profile, ProfileRepository } from '../../profile';
import { User, UserErrors, UserRepository } from '../../user';
import { AccountDTO } from '../dto';

export const CreateUserErrors = {
  EMAIL_ALREADY_IN_USE: UserErrors.EMAIL_ALREADY_IN_USE,
  ...AppLocaleErrors,
} as const;

export interface CreateUserInput {
  id: string;
  name: string;
  email: string;
  password: string;
  avatarUrl?: string;
  locale?: string;
}

export type CreateUserOutput = AccountDTO;

export class CreateUser implements UseCase<CreateUserInput, CreateUserOutput> {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly passwordRepository: PasswordRepository,
    private readonly profileRepository: ProfileRepository,
    private readonly passwordCrypto: PasswordCryptoProvider,
    private readonly transactionManager: TransactionManager,
  ) {}

  async execute(input: CreateUserInput): Promise<Result<CreateUserOutput>> {
    const email = await this.ensureEmailAvailable(input.email);
    if (email.isFailure) return Result.fail(email.errors!);
    const name = this.validateName(input.name);
    if (name.isFailure) return Result.fail(name.errors!);
    const password = this.validatePassword(input.password);
    if (password.isFailure) return Result.fail(password.errors!);
    const locale = this.validateLocale(input.locale);
    if (locale.isFailure) return Result.fail(locale.errors!);

    const hash = await this.hashPassword(password.instance);
    if (hash.isFailure) return Result.fail(hash.errors!);
    const passwordEntity = this.buildPassword(input.id, hash.instance);
    if (passwordEntity.isFailure) return Result.fail(passwordEntity.errors!);
    const user = this.buildUser(input, locale.instance);
    if (user.isFailure) return Result.fail(user.errors!);
    const profile = this.buildProfile(input);
    if (profile.isFailure) return Result.fail(profile.errors!);

    const persisted = await this.persist(user.instance, passwordEntity.instance, profile.instance);
    if (persisted.isFailure) return Result.fail(persisted.errors!);
    return this.toOutput(user.instance, profile.instance);
  }

  private async ensureEmailAvailable(value?: unknown): Promise<Result<Email>> {
    const email = Email.tryCreate(typeof value === 'string' ? value : '');
    if (email.isFailure) return Result.fail(email.errors!);
    const existing = await this.userRepository.findByEmail(email.instance.value);
    if (existing.isFailure) return Result.fail(existing.errors!);
    if (existing.instance) return Result.fail(CreateUserErrors.EMAIL_ALREADY_IN_USE);
    return email;
  }

  private validateName(value?: unknown): Result<PersonName> {
    return PersonName.tryCreate(typeof value === 'string' ? value : '');
  }

  private validatePassword(value?: unknown): Result<StrongPassword> {
    return StrongPassword.tryCreate(typeof value === 'string' ? value : '');
  }

  private validateLocale(value?: unknown): Result<AppLocaleCode> {
    if (value === undefined) return Result.ok(DEFAULT_APP_LOCALE);
    const parsed = AppLocale.tryCreate(value);
    if (parsed.isFailure) return Result.fail(parsed.errors!);
    return Result.ok(parsed.instance.value);
  }

  private hashPassword(password: StrongPassword): Promise<Result<string>> {
    return this.passwordCrypto.hash(password.value);
  }

  private buildPassword(userId: string, hash: string): Result<Password> {
    return Password.tryCreate({ id: Id.createUUID(), userId, value: hash });
  }

  private buildUser(input: CreateUserInput, locale: AppLocaleCode): Result<User> {
    return User.tryCreate({ id: input.id, email: input.email, locale });
  }

  private buildProfile(input: CreateUserInput): Result<Profile> {
    return Profile.tryCreate({ id: input.id, name: input.name, avatarUrl: input.avatarUrl });
  }

  private persist(user: User, password: Password, profile: Profile): Promise<Result<void>> {
    return Result.tryAsync(() =>
      this.transactionManager.runInTransaction(async (tx) => {
        (await this.userRepository.create(user, tx)).validator.throwsIfFailed();
        (await this.passwordRepository.create(password, tx)).validator.throwsIfFailed();
        (await this.profileRepository.create(profile, tx)).validator.throwsIfFailed();
      }),
    );
  }

  private toOutput(user: User, profile: Profile): Result<CreateUserOutput> {
    return Result.ok({
      id: user.id,
      name: profile.name,
      email: user.email,
      avatarUrl: profile.avatarUrl,
      locale: user.locale,
    });
  }
}
