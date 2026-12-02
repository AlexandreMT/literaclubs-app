# LiteraClubs

TurboRepo monorepo with a Next.js frontend, a NestJS backend (Prisma + Postgres) and a shared kernel (`@literaclubs/shared`).

## Getting started

On the machine where `/new-project` ran, the env files already exist:

```bash
npm install
npm run dev
```

On a fresh clone, create them first (they are not committed):

```bash
cp apps/backend/.env.example apps/backend/.env
cp apps/frontend/.env.example apps/frontend/.env
```

Then set `JWT_SECRET` in `apps/backend/.env` to a random value, for example the output of `openssl rand -hex 32`. The backend refuses to start until it is set to at least 32 characters.

`npm run dev` starts Postgres through Docker Compose, builds the shared packages, then starts the frontend (http://localhost:3000) and the backend (http://localhost:4000; every route answers under `/api/v1`, for example http://localhost:4000/api/v1/tasks, and the API docs are at http://localhost:4000/docs). Stopping it (Ctrl+C) also runs `docker compose down`, so the Postgres container does not keep holding its port; the data stays in the `postgres_data` volume. The Postgres host port is in `apps/backend/docker-compose.yml` and `DATABASE_URL`; when 5432 is taken on your machine, change both.

## Layout

- `apps/frontend`: Next.js (App Router, Tailwind CSS, next-intl)
- `apps/backend`: NestJS and Prisma
- `packages/shared`: shared kernel
- `modules/*`: domain modules
- `.docs`: documentation; `.docs/design-system` holds the style guide, `DESIGN.md` and `style-source.md`; `.docs/mockups` holds temporary screen layout proposals

## Languages

UI languages: pt-BR (default: pt-BR). Messages live in `apps/frontend/messages/<locale>.json`.

## Authentication

The backend protects every route with a JWT guard; open routes are marked `@Public()`. `/new-project` generated `JWT_SECRET` in `apps/backend/.env` on the machine that created the project; every clone sets its own (see Getting started).

## Scripts

- `npm run build`
- `npm run lint`
- `npm test`
- `npm --workspace apps/backend run prisma:generate`

See `CLAUDE.md` for the full reference card and `.claude/rules` for the conventions.
