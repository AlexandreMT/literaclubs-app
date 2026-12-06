# LiteraClubs

Reference card for this repository. The working conventions live in `.claude/rules` (path-scoped, loaded when matching files are touched).

## Stack

TurboRepo monorepo: Next.js (App Router, `src/`) with Tailwind CSS and next-intl (no locale routing), NestJS, Prisma + Postgres (Docker Compose), Jest. Versions are the latest stable releases at generation time; `package.json` files and `apps/backend/docker-compose.yml` record them.

## Non-negotiable rules

1. Each module owns its tables: another module never reads or writes them directly; it calls the owner's use case or query.
2. Every external service sits behind a `.provider.ts` contract (`domain/external-service-provider.md`).
3. Instants are stored in UTC (`timestamptz`), never in Brasília time; calendar dates travel as `YYYY-MM-DD` (`date-time-storage.md`).
4. Money is an integer in minor units with its ISO 4217 currency, never a float (`money-minor-units.md`).
5. No UI text in code: it lives in `apps/frontend/messages/<locale>.json`.
6. The API answers with a stable error code and its parameters, never ready-made text; the frontend translates the code.
7. Permissions are checked on the server; hiding a button is not access control.
8. Code asks whether a feature (and its limit) is available, never which plan the user or club has.
9. Secrets never enter the repository.
10. Every task points to a board item (`LC-123`) and a PRD requirement (`REQ-55`).

## Notion workflow

Product, PRD, decisions and the task board live in the [LiteraClubs project hub](https://app.notion.com/p/41a1e26e25a681b490f4f79322bd36ce) on Notion; read it when a task needs that context.

- The task's acceptance criteria are its definition of done: check each one before calling the task finished.
- A finished task does not mean its requirement is delivered: the `REQ-xx` delivery status is set by hand after validation in the product, never by the agent.
- A new technical decision becomes an entry in _Tecnologias e Decisões Técnicas_ with status Decidido and a short reason: propose the entry to the user.
- Before building something, check whether a ready-made service can be integrated more safely and cheaply.

## Paths

- `apps/frontend`: Next.js app
- `apps/backend`: NestJS API and Prisma (`apps/backend/prisma`)
- `packages/shared`: shared kernel, package `@literaclubs/shared`
- `modules/*`: domain modules (entities, value objects, use cases, tests)
- `.docs`: project documentation (the leading dot keeps it at the top of the folder view). `.docs/design-system` holds the style material: the sources the theme came from, copied as-is (Prettier skips them), and `style-source.md`; `DESIGN.md` there is the design brief and style reference. `.docs/mockups/<screen>/` holds temporary HTML layout proposals for screens (not part of the design system). Put new general documentation in `.docs`, not in a `docs/` folder.

## Documents written by skills

This project never has a root `docs/` folder. Any skill or plugin whose default path starts with `docs/` writes under `.docs/` instead; this preference overrides the skill's default:

- superpowers `brainstorming` specs: `.docs/superpowers/specs/YYYY-MM-DD-<topic>-design.md`
- superpowers `writing-plans` plans: `.docs/superpowers/plans/YYYY-MM-DD-<feature-name>.md`
- When a skill refers to a file under `docs/superpowers/...`, read it as the same path under `.docs/superpowers/...`.

## Commands

- `npm run dev`: starts Postgres via Docker and both apps (`scripts/dev.mjs`); stopping it also stops and removes the Postgres container
- `npm run build`
- `npm run lint`: turbo lint, `prettier --check` on `ts`, `tsx` and `md` (`npm run format` fixes it), then `check:arch` (dependency-cruiser), `check:prisma-boundaries` and `check:rules-sync`
- `npm test`: `node --test "scripts/**/*.test.mjs"`, then turbo test in each workspace
- `npm --workspace apps/backend run prisma:generate`

## API

- Every backend route answers under `/api/v1` (`applyApiPrefix` in `apps/backend/src/shared/http`): `@Controller('tasks')` is served at `/api/v1/tasks`. Never write `api/v1` in a controller path; a breaking change gets `@Version('2')`.
- Swagger UI at `/docs`; `NEXT_PUBLIC_API_URL` in `apps/frontend/.env` already ends in `/api/v1`.

## Project settings

- UI languages: pt-BR (default: pt-BR); all UI text lives in `apps/frontend/messages/<locale>.json`
- Auth: jwt
- JWT auth is global in the backend (`apps/backend/src/shared`); see `.claude/rules/backend/controller-auth.md`

## Skills

- `config-new-module`: new full-stack module (domain package, Nest module with Prisma model, frontend module)
- `module-aggregate`: new aggregate inside an existing domain module
- `create-rule`: turn a repeated mistake into a `.claude/rules` file
- `config-i18n --add <locale>`: add a UI language
- `config-theme`: re-derive the theme

## Rule candidates

At the end of every task, check whether something done or corrected in it is a convention that will come up again: a mistake you fixed, a choice the user corrected, a pattern you had to explain. If so, propose it as a rule and say where it applies, using the narrowest scope: one module (`modules/<module>/**`), one layer (domain, backend, frontend), or every file. Something every task needs belongs in this file instead. Write it with `create-rule` only after the user approves.
