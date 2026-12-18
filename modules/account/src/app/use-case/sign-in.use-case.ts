import { Email, Result, UseCase } from '@literaclubs/shared';
import { Password, PasswordCryptoProvider, PasswordRepository } from '../../password';
import { Profile, ProfileRepository } from '../../profile';
import { User, UserRepository } from '../../user';
import { AccountDTO } from '../dto';

export const SignInErrors = {
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  PROFILE_MISSING: 'PROFILE_MISSING',
} as const;

export interface SignInInput {
  email: string;
  password: string;
}

export class SignIn implements UseCase<SignInInput, AccountDTO> {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly passwordRepository: PasswordRepository,
    private readonly profileRepository: ProfileRepository,
    private readonly passwordCrypto: PasswordCryptoProvider,
  ) {}

  async execute(input: SignInInput): Promise<Result<AccountDTO>> {
    const candidate = typeof input.password === 'string' ? input.password : '';
    const user = await this.loadUser(input.email, candidate);
    if (user.isFailure) return Result.fail(user.errors!);
    const password = await this.loadPassword(user.instance.id, candidate);
    if (password.isFailure) return Result.fail(password.errors!);
    const matches = await this.ensurePasswordMatches(candidate, password.instance.value);
    if (matches.isFailure) return Result.fail(matches.errors!);
    const profile = await this.loadProfile(user.instance.id);
    if (profile.isFailure) return Result.fail(profile.errors!);
    return this.toOutput(user.instance, profile.instance);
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

  private async loadPassword(userId: string, candidate: string): Promise<Result<Password>> {
    const found = await this.passwordRepository.findCurrentByUserId(userId);
    if (found.isFailure) return Result.fail(found.errors!);
    if (!found.instance) {
      await this.passwordCrypto.hash(candidate);
      return Result.fail(SignInErrors.INVALID_CREDENTIALS);
    }
    return Result.ok(found.instance);
  }

  private async loadProfile(userId: string): Promise<Result<Profile>> {
    const found = await this.profileRepository.findById(userId);
    if (found.isFailure) return Result.fail(found.errors!);
    if (!found.instance) return Result.fail(SignInErrors.PROFILE_MISSING);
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

  private toOutput(user: User, profile: Profile): Result<AccountDTO> {
    return Result.ok({ id: user.id, name: profile.name, email: user.email, locale: user.locale });
  }
}
