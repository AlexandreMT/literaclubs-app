<!-- Antigravity instructions mirrored and adapted from CLAUDE.md. Keep in sync with CLAUDE.md when project conventions change. -->

# LiteraClubs

Reference card for this repository in Antigravity. Working conventions live in `.agents/rules/` (path-scoped via `trigger: glob` / `trigger: always_on`, synced from `.claude/rules/`).

## Stack

TurboRepo monorepo: Next.js (App Router, `src/`) with Tailwind CSS and next-intl (no locale routing), NestJS, Prisma + Postgres (Docker Compose), Jest. Versions are the latest stable releases at generation time; `package.json` files and `apps/backend/docker-compose.yml` record them.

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
- `npm run lint`
- `npm test`
- `npm --workspace apps/backend run prisma:generate`
- `node .agents/scripts/sync-claude-rules.mjs`: re-sync `.agents/rules/` from `.claude/rules/` (add `--check` to verify sync without writing)

## Local preview servers (from `.claude/launch.json`)

Antigravity does not read `.claude/launch.json`. Start any of these on demand with `run_command` (`IsDaemon: true`) and inspect/screenshot via the `browser` subagent:

| Name          | Port   | Command                                                                   |
| :------------ | :----- | :------------------------------------------------------------------------ |
| `frontend`    | `3000` | `npm run dev --workspace=@literaclubs/frontend`                           |
| `backend`     | `4000` | `npm run start:dev --workspace=@literaclubs/backend`                      |
| `style-guide` | `4321` | `python3 -m http.server 4321 --directory .docs/design-system/style-guide` |
| `mockups`     | `4322` | `python3 -m http.server 4322 --directory .docs`                           |

## API

- Every backend route answers under `/api/v1` (`applyApiPrefix` in `apps/backend/src/shared/http`): `@Controller('tasks')` is served at `/api/v1/tasks`. Never write `api/v1` in a controller path; a breaking change gets `@Version('2')`.
- Swagger UI at `/docs`; `NEXT_PUBLIC_API_URL` in `apps/frontend/.env` already ends in `/api/v1`.

## Project settings

- UI languages: pt-BR (default: pt-BR); all UI text lives in `apps/frontend/messages/<locale>.json`
- Auth: jwt
- JWT auth is global in the backend (`apps/backend/src/shared`); see `.agents/rules/backend-controller-auth.md` (synced from `.claude/rules/backend/controller-auth.md`)

## Skills

Registered from `.claude/skills/` via `.agents/skills.json` (except `create-rule`, which uses the Antigravity-adapted version in `.agents/skills/create-rule/SKILL.md`):

- `config-new-module`: new full-stack module (domain package, Nest module with Prisma model, frontend module)
- `module-aggregate`: new aggregate inside an existing domain module
- `create-rule`: turn a repeated mistake into a `.claude/rules` file and sync it to `.agents/rules`
- `config-i18n --add <locale>`: add a UI language
- `config-theme`: re-derive the theme

## Antigravity tool mapping for shared `.claude/skills`

Shared skill instructions under `.claude/skills/` were written for Claude Code; apply these native Antigravity equivalents when running them:

- `AskUserQuestion` -> `ask_question`
- `Read` / `Write` / `Edit` -> `read_file` / `write_file` / `edit_file`
- `Bash` (`run_in_background: true`) -> `run_command` (use `WaitMsBeforeAsync: 500` for long tasks, or `IsDaemon: true` for dev servers)
- `.claude/launch.json` + screenshots -> start server with `run_command` (`IsDaemon: true`) and inspect/capture with the `browser` subagent
- Rules source of truth: `.claude/rules/` is canonical for both Claude Code and Antigravity; never hand-edit generated files under `.agents/rules/` — edit `.claude/rules/` and run `node .agents/scripts/sync-claude-rules.mjs`.
