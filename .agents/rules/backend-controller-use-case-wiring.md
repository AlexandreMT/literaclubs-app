---
trigger: glob
globs: '**/apps/backend/src/**/*.controller.ts, **/apps/backend/src/**/*.module.ts'
description: 'The Controller Builds the Use Case With the Concrete Adapters'
---

<!-- Generated from .claude/rules/backend/controller-use-case-wiring.md by .agents/scripts/sync-claude-rules.mjs — edit the source file and re-run the script -->

# The Controller Builds the Use Case With the Concrete Adapters

The controller's constructor receives the concrete adapters (`UserPrisma`, `BcryptPasswordCrypto`, `PrismaService` as the `TransactionManager`), and each route method creates the use case with `new SignIn(...)` and calls `execute`. The module lists those classes in `providers`. Use cases are plain domain classes: they are never `@Injectable`, never registered in a module, and no string or `Symbol` token stands for a repository interface. A token adds a second name for the same class, and registering a use case puts Nest decorators in the domain package. The module's own adapters come from its `provider/` folder; an adapter supplied by another module (`AccountDirectoryPrisma`) is imported only from that module's public barrel (`../../account`), never from its `provider/` path (see `module-boundaries.md`).

## Incorrect

The repository is bound to a token, and the use case is injected as a Nest provider.

```ts
// account.module.ts
providers: [{ provide: 'UserRepository', useClass: UserPrisma }, SignIn],

// auth.controller.ts
constructor(private readonly signIn: SignIn) {}

async signIn(@Body() body: SignInBody) {
  const result = await this.signIn.execute({ email: body.email, password: body.password });
```

## Correct

The module lists the adapters; the method builds the use case.

```ts
// account.module.ts
providers: [UserPrisma, PasswordPrisma, ProfilePrisma, BcryptPasswordCrypto],

// auth.controller.ts
constructor(
  private readonly userPrisma: UserPrisma,
  private readonly passwordPrisma: PasswordPrisma,
  private readonly profilePrisma: ProfilePrisma,
  private readonly passwordCrypto: BcryptPasswordCrypto,
) {}

async signIn(@Body() body: SignInBody) {
  const result = await new SignIn(this.userPrisma, this.passwordPrisma, this.profilePrisma, this.passwordCrypto)
    .execute({ email: body?.email, password: body?.password });
```

## Reference (example paths)

- `apps/backend/src/modules/account/controller/auth.controller.ts`
- `apps/backend/src/modules/account/account.module.ts`
