import { Email, PersonName, Result, StrongPassword, TransactionManager, UseCase } from '@literaclubs/shared';
import { Password, PasswordCryptoProvider, PasswordRepository } from '../../password';
import { User, UserDTO, UserErrors, UserRepository } from '../../user';

export const CreateUserErrors = {
  EMAIL_ALREADY_IN_USE: UserErrors.EMAIL_ALREADY_IN_USE,
} as const;

export interface CreateUserInput {
  id: string;
  name: string;
  email: string;
  password: string;
  avatarUrl?: string;
}

export type CreateUserOutput = UserDTO;

export class CreateUser implements UseCase<CreateUserInput, CreateUserOutput> {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly passwordRepository: PasswordRepository,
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

    const hash = await this.hashPassword(password.instance);
    if (hash.isFailure) return Result.fail(hash.errors!);
    const passwordEntity = this.buildPassword(input.id, hash.instance);
    if (passwordEntity.isFailure) return Result.fail(passwordEntity.errors!);
    const user = this.buildUser(input);
    if (user.isFailure) return Result.fail(user.errors!);

    const persisted = await this.persist(user.instance, passwordEntity.instance);
    if (persisted.isFailure) return Result.fail(persisted.errors!);
    return this.toOutput(user.instance);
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

  private hashPassword(password: StrongPassword): Promise<Result<string>> {
    return this.passwordCrypto.hash(password.value);
  }

  private buildPassword(id: string, hash: string): Result<Password> {
    return Password.tryCreate({ id, value: hash });
  }

  private buildUser(input: CreateUserInput): Result<User> {
    return User.tryCreate({
      id: input.id,
      name: input.name,
      email: input.email,
      avatarUrl: input.avatarUrl,
    });
  }

  private persist(user: User, password: Password): Promise<Result<void>> {
    return Result.tryAsync(() =>
      this.transactionManager.runInTransaction(async (tx) => {
        (await this.userRepository.create(user, tx)).validator.throwsIfFailed();
        (await this.passwordRepository.create(password, tx)).validator.throwsIfFailed();
      }),
    );
  }

  private toOutput(user: User): Result<CreateUserOutput> {
    return Result.ok({
      id: user.id,
      name: user.name,
      email: user.email,
      avatarUrl: user.avatarUrl,
    });
  }
}
