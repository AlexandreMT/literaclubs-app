import { Result, ValueObject, ValueObjectConfig } from '../base';

export type StrongPasswordRequirement = 'minLength' | 'uppercase' | 'lowercase' | 'number' | 'symbol';

export interface StrongPasswordCheck {
  requirement: StrongPasswordRequirement;
  met: boolean;
}

const MIN_LENGTH = 8;

// Single source of the strong-password rule: isStrong, tryCreate and the UI checklist all read from here.
const REQUIREMENT_RULES: ReadonlyArray<{ requirement: StrongPasswordRequirement; test: (value: string) => boolean }> = [
  { requirement: 'minLength', test: (value) => value.length >= MIN_LENGTH },
  { requirement: 'uppercase', test: (value) => /[A-Z]/.test(value) },
  { requirement: 'lowercase', test: (value) => /[a-z]/.test(value) },
  { requirement: 'number', test: (value) => /[0-9]/.test(value) },
  { requirement: 'symbol', test: (value) => /[^A-Za-z0-9]/.test(value) },
];

export const StrongPasswordErrors = { WEAK_PASSWORD: 'WEAK_PASSWORD' } as const;

export class StrongPassword extends ValueObject<string, ValueObjectConfig> {
  private static readonly WEAK_PASSWORD = StrongPasswordErrors.WEAK_PASSWORD;
  public static readonly MIN_LENGTH = MIN_LENGTH;

  constructor(value?: string, config?: ValueObjectConfig) {
    if (!StrongPassword.isStrong(value)) {
      throw new Error('strong-password.too-weak');
    }

    super(value as string, config);
  }

  public static checkRequirements(value?: string): StrongPasswordCheck[] {
    const password = value ?? '';
    return REQUIREMENT_RULES.map(({ requirement, test }) => ({ requirement, met: test(password) }));
  }

  public static isStrong(value?: string): boolean {
    return StrongPassword.checkRequirements(value).every((check) => check.met);
  }

  public static create(value: string, config?: ValueObjectConfig): StrongPassword {
    const result = StrongPassword.tryCreate(value, config);
    result.validator.throwsIfFailed();
    return result.instance;
  }

  public static tryCreate(value: string, config?: ValueObjectConfig): Result<StrongPassword> {
    try {
      if (!StrongPassword.isStrong(value)) {
        throw new Error(StrongPassword.WEAK_PASSWORD);
      }
      return Result.ok(new StrongPassword(value, config));
    } catch (error: unknown) {
      return Result.fail(error instanceof Error ? error.message : StrongPassword.WEAK_PASSWORD);
    }
  }
}
