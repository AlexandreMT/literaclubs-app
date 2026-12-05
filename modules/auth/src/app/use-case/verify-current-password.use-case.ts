import { Result, UseCase } from '@literaclubs/shared';
import { PasswordCryptoProvider, PasswordRepository } from '../../password';
import { UserErrors } from '../../user';

export const VerifyCurrentPasswordErrors = {
  ACCOUNT_NOT_FOUND: UserErrors.ACCOUNT_NOT_FOUND,
  INVALID_CURRENT_PASSWORD: 'INVALID_CURRENT_PASSWORD',
} as const;

export interface VerifyCurrentPasswordInput {
  userId: string;
  candidate: unknown;
}

// The one check of "the password the person typed is their current one", shared by every sensitive account change.
export class VerifyCurrentPassword implements UseCase<VerifyCurrentPasswordInput, string> {
  constructor(
    private readonly passwordRepository: PasswordRepository,
    private readonly passwordCrypto: PasswordCryptoProvider,
  ) {}

  // Answers the current password hash so a caller can compare more against it.
  async execute(input: VerifyCurrentPasswordInput): Promise<Result<string>> {
    const current = await this.passwordRepository.findCurrentByUserId(input.userId);
    if (current.isFailure) return Result.fail(current.errors!);
    if (!current.instance) return Result.fail(VerifyCurrentPasswordErrors.ACCOUNT_NOT_FOUND);
    const plain = typeof input.candidate === 'string' ? input.candidate : '';
    // An empty candidate still pays for one compare, then fails; a compare failure never leaks its message.
    const compared = await this.passwordCrypto.compare(plain, current.instance.value);
    if (compared.isFailure || !compared.instance || plain === '') {
      return Result.fail(VerifyCurrentPasswordErrors.INVALID_CURRENT_PASSWORD);
    }
    return Result.ok(current.instance.value);
  }
}
