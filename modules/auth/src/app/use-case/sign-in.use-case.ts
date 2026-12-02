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
    const candidate = typeof input.password === 'string' ? input.password : '';
    const user = await this.loadUser(input.email, candidate);
    if (user.isFailure) return Result.fail(user.errors!);
    const password = await this.loadPassword(user.instance.id, candidate);
    if (password.isFailure) return Result.fail(password.errors!);
    const matches = await this.ensurePasswordMatches(candidate, password.instance.value);
    if (matches.isFailure) return Result.fail(matches.errors!);
    return this.toOutput(user.instance);
  }

  private async loadUser(email: string | undefined, candidate: string): Promise<Result<User>> {
    const parsed = Email.tryCreate(typeof email === 'string' ? email : '');
    const found = parsed.isFailure ? undefined : await this.userRepository.findByEmail(parsed.instance.value);
    if (found?.isFailure) return Result.fail(found.errors!);
    if (!found?.instance) {
      // Same bcrypt cost as a wrong password, so the response time does not reveal the email.
      await this.passwordCrypto.hash(candidate);
      return Result.fail(SignInErrors.INVALID_CREDENTIALS);
    }
    return Result.ok(found.instance);
  }

  private async loadPassword(id: string, candidate: string): Promise<Result<Password>> {
    const found = await this.passwordRepository.findById(id);
    if (found.isFailure) return Result.fail(found.errors!);
    if (!found.instance) {
      await this.passwordCrypto.hash(candidate);
      return Result.fail(SignInErrors.INVALID_CREDENTIALS);
    }
    return Result.ok(found.instance);
  }

  private async ensurePasswordMatches(candidate: string, hash: string): Promise<Result<void>> {
    // An empty candidate still pays for one compare, then fails; a compare failure never leaks its message.
    const compared = await this.passwordCrypto.compare(candidate, hash);
    if (compared.isFailure || !compared.instance || candidate === '') {
      return Result.fail(SignInErrors.INVALID_CREDENTIALS);
    }
    return Result.ok();
  }

  private toOutput(user: User): Result<AuthenticatedUser> {
    return Result.ok({ id: user.id, name: user.name, email: user.email });
  }
}
