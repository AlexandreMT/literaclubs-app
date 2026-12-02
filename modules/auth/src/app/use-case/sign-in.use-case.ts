import { AuthenticatedUser, Email, Result, UseCase } from '@literaclubs/shared';
import { Password, PasswordCryptoProvider, PasswordRepository } from '../../password';
import { User, UserRepository } from '../../user';

export const SignInErrors = {
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
} as const;

export interface SignInInput {
  email: string;
  password: string;
}

export class SignIn implements UseCase<SignInInput, AuthenticatedUser> {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly passwordRepository: PasswordRepository,
    private readonly passwordCrypto: PasswordCryptoProvider,
  ) {}

  async execute(input: SignInInput): Promise<Result<AuthenticatedUser>> {
    const user = await this.loadUser(input.email, input.password);
    if (user.isFailure) return Result.fail(user.errors!);
    const password = await this.loadPassword(user.instance.id);
    if (password.isFailure) return Result.fail(password.errors!);
    const matches = await this.ensurePasswordMatches(input.password, password.instance.value);
    if (matches.isFailure) return Result.fail(matches.errors!);
    return this.toOutput(user.instance);
  }

  private async loadUser(email?: string, plain?: string): Promise<Result<User>> {
    const parsed = Email.tryCreate(email ?? '');
    const found = parsed.isFailure ? undefined : await this.userRepository.findByEmail(parsed.instance.value);
    if (found?.isFailure) return Result.fail(found.errors!);
    if (!found?.instance) {
      // Same bcrypt cost as a wrong password, so the response time does not reveal the email.
      await this.passwordCrypto.hash(plain ?? '');
      return Result.fail(SignInErrors.INVALID_CREDENTIALS);
    }
    return Result.ok(found.instance);
  }

  private async loadPassword(id: string): Promise<Result<Password>> {
    const found = await this.passwordRepository.findById(id);
    if (found.isFailure) return Result.fail(found.errors!);
    if (!found.instance) return Result.fail(SignInErrors.INVALID_CREDENTIALS);
    return Result.ok(found.instance);
  }

  private async ensurePasswordMatches(plain: string | undefined, hash: string): Promise<Result<void>> {
    if (!plain) return Result.fail(SignInErrors.INVALID_CREDENTIALS);
    const compared = await this.passwordCrypto.compare(plain, hash);
    if (compared.isFailure) return Result.fail(compared.errors!);
    if (!compared.instance) return Result.fail(SignInErrors.INVALID_CREDENTIALS);
    return Result.ok();
  }

  private toOutput(user: User): Result<AuthenticatedUser> {
    return Result.ok({ id: user.id, name: user.name, email: user.email });
  }
}
