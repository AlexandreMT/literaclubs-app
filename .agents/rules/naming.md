---
trigger: always_on
---

<!-- Generated from .claude/rules/naming.md by .agents/scripts/sync-claude-rules.mjs — edit the source file and re-run the script -->

# English Code Names and kebab-case Files With a Role Suffix

Folders, files, classes, types, and identifiers are in English, even when the business conversation is in Portuguese (UI text may be in Portuguese). Files are kebab-case and end with a suffix stating their role, which is what the barrels, the scaffold scripts, and the path-scoped rules rely on:

- Tests: `.test.ts` (domain and kernel) and `.spec.ts` / `.e2e-spec.ts` (backend), inside `__tests__/unit` or `__tests__/e2e` (see `test-location.md`)
- Domain (`modules/*/src`): `.entity.ts`, `.vo.ts`, `.enum.ts`, `.dto.ts`, `.repository.ts`, `.query.ts`, `.provider.ts` (external-service contract, see `domain/external-service-provider.md`), `.use-case.ts`, `.service.ts`, `.errors.ts`, `.constant.ts`, `.event.ts` (domain event types and their name constants)
- Backend (`apps/backend/src`): `.controller.ts`, `.request.ts` (body and query classes, `XxxBody`) and `.response.ts` (response classes, `XxxResponse`) in `controller/`, `.prisma.ts` and `.provider.ts` (the external-service implementation, `bcrypt-password-crypto.provider.ts`) in `provider/`, `.command.ts` (a command-line entry point, `grant-super-admin.command.ts`) in `command/`, run from the build through an npm script (`node dist/modules/<module>/command/<name>.command.js`, never `ts-node` in production), `.listener.ts` in `listener/` (subscribes to domain events), `.worker.ts` in `worker/` (consumes a job queue, `mail-delivery.worker.ts`), `.module.ts` at the module root
- Frontend (`apps/frontend/src/modules`): `.component.tsx`, `.page.tsx`, `.schema.ts`, `-api.client.ts`, hooks as `use-*.ts`

## Incorrect

The names are in Portuguese, and the file has no role suffix, so no rule picks it up.

```text
modules/projeto/src/projeto/model/Projeto.ts
modules/projeto/src/projeto/use-case/salvarProjeto.ts
apps/frontend/src/modules/projeto/components/FormularioProjeto.tsx
```

## Correct

The names are in English, kebab-case, with a role suffix.

```text
modules/project/src/project/model/project.entity.ts
modules/project/src/project/use-case/save-project.use-case.ts
apps/frontend/src/modules/project/components/project-form.component.tsx
```
