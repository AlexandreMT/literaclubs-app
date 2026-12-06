---
trigger: glob
globs: '**/modules/*/src/**/provider/*.ts, **/modules/*/src/**/use-case/*.use-case.ts, **/apps/backend/src/**/provider/*.ts'
description: 'External Services Are a .provider.ts Contract in the Domain, Implemented in the Backend'
---

<!-- Generated from .claude/rules/domain/external-service-provider.md by .agents/scripts/sync-claude-rules.mjs — edit the source file and re-run the script -->

# External Services Are a `.provider.ts` Contract in the Domain, Implemented in the Backend

Anything the domain needs from outside (hashing, sending e-mail, storing files) is an interface `XxxProvider` in `modules/<module>/src/<aggregate>/provider/<name>.provider.ts`, whose methods return `Promise<Result<T>>`. The use case receives it in its constructor. The implementation is a class named for the technology (`BcryptPasswordCrypto`) in `apps/backend/src/modules/<module>/provider/<tech>-<name>.provider.ts`, wraps the library call in `Result.tryAsync`, and is registered in the module's `providers`. A library imported inside `modules/*` ties the domain to it and makes the use case untestable without the real service.

## Incorrect

The use case imports `bcrypt` and hashes the password itself.

```ts
// modules/account/src/app/use-case/create-user.use-case.ts
import { hash } from 'bcrypt';

private hashPassword(password: StrongPassword): Promise<Result<string>> {
  return Result.tryAsync(() => hash(password.value, 10));
}
```

## Correct

The domain holds the contract; the backend holds the `bcrypt` implementation.

```ts
// modules/account/src/password/provider/password-crypto.provider.ts
export interface PasswordCryptoProvider {
  hash(plain: string): Promise<Result<string>>;
  compare(plain: string, hash: string): Promise<Result<boolean>>;
}

// apps/backend/src/modules/account/provider/bcrypt-password-crypto.provider.ts
@Injectable()
export class BcryptPasswordCrypto implements PasswordCryptoProvider {
  async hash(plain: string): Promise<Result<string>> {
    return Result.tryAsync(() => hash(plain, BCRYPT_COST));
  }
  // compare(...) the same way
}
```

## Reference (example paths)

- `modules/account/src/password/provider/password-crypto.provider.ts`
- `apps/backend/src/modules/account/provider/bcrypt-password-crypto.provider.ts`
