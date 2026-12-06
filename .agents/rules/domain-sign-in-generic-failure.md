---
trigger: glob
globs: '**/modules/account/src/**/use-case/*.use-case.ts, **/apps/backend/src/modules/account/**/*.controller.ts'
description: 'Sign-in Never Reveals Whether the E-mail Exists'
---

<!-- Generated from .claude/rules/domain/sign-in-generic-failure.md by .agents/scripts/sync-claude-rules.mjs — edit the source file and re-run the script -->

# Sign-in Never Reveals Whether the E-mail Exists

Every sign-in failure caused by the credentials (unknown or malformed e-mail, user without a password, wrong or empty password) returns the single code `SignInErrors.INVALID_CREDENTIALS`, which the controller maps to `401`. The paths that find no password to compare still call `passwordCrypto.hash(candidate)` once, so all of them cost one bcrypt round and take the same time. A separate code, a `404`, or a faster answer for an unknown e-mail tells an attacker which addresses have an account.

## Incorrect

Each failure has its own code, and the unknown e-mail returns before any bcrypt work.

```ts
private async loadUser(email: string): Promise<Result<User>> {
  const found = await this.userRepository.findByEmail(email);
  if (found.isFailure) return Result.fail(found.errors!);
  if (!found.instance) return Result.fail(SignInErrors.USER_NOT_FOUND); // controller: 404
  return Result.ok(found.instance);
}
// ensurePasswordMatches fails with SignInErrors.WRONG_PASSWORD (401)
```

## Correct

One code for every credential failure, and the same bcrypt cost on each path.

```ts
private async loadUser(email: string | undefined, candidate: string): Promise<Result<User>> {
  const parsed = Email.tryCreate(typeof email === 'string' ? email : '');
  const found = parsed.isFailure ? undefined : await this.userRepository.findByEmail(parsed.instance.value);
  if (found?.isFailure) return Result.fail(found.errors!);
  if (!found?.instance) {
    await this.passwordCrypto.hash(candidate);
    return Result.fail(SignInErrors.INVALID_CREDENTIALS);
  }
  return Result.ok(found.instance);
}
```

## Reference (example paths)

- `modules/account/src/app/use-case/sign-in.use-case.ts`
- `apps/backend/src/modules/account/controller/auth.controller.ts` (`signIn`)
