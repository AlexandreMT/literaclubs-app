---
trigger: glob
globs: '**/modules/**, **/apps/backend/src/**'
description: 'Use Domain Events for Best-Effort Side Effects and Module-Owned Mail Templates'
---

<!-- Generated from .claude/rules/domain/domain-events-and-mail.md by .agents/scripts/sync-claude-rules.mjs — edit the source file and re-run the script -->

# Use Domain Events for Best-Effort Side Effects and Module-Owned Mail Templates

Choose between a synchronous port and a domain event by asking whether a delivery failure changes the command's HTTP outcome:

- **Synchronous port (`MailSenderProvider` through `import type`):** only when a failure to accept the mail for delivery (render or queueing; `Result.ok()` means accepted, not delivered) must fail the command and change the HTTP answer, such as the e-mail confirmation link that answers `503 MAIL_DELIVERY_FAILED`.
- **Domain event (`DomainEventPublisher` from `@literaclubs/shared`):** for best-effort side effects, such as security notices or reactions in another module. A listener failure is logged without personal data and never fails the command.
- **Event naming:** `<module>.<past_tense_fact>` (`'account.password_changed'`, `'account.email_change_requested'`), declared with its payload type in a `.event.ts` file.
- **Mail copy belongs to the owning module:** `notification` is a business-agnostic delivery channel (`MailTemplateRegistry` and `QueuedMailSender`, which queues the mail for the delivery worker). Never add business template names or copy to `modules/notification` or `apps/backend/src/modules/notification`. Each owning module keeps its templates in `apps/backend/src/modules/<module>/messages/pt-BR.json` with namespaced keys (`<module>.<templateName>`) and registers them, along with its `InProcessEventBus` listeners, in `onModuleInit`.
- **Use-case tests** pass a fake publisher and assert on the published events, not on mail.

## Incorrect

```ts
// modules/notification/src/email/model/mail-template.constant.ts: notification knows about account
export const MAIL_TEMPLATES = ['passwordChangedNotice'] as const;

// modules/account/src/app/use-case/change-password.use-case.ts: a best-effort notice sent synchronously
await this.mailSender.send({ to: user.email, template: 'passwordChangedNotice', params: { name } });
```

## Correct

```ts
// modules/account/src/app/use-case/change-password.use-case.ts: publish a past-tense domain event
await this.eventPublisher.publish({
  name: ACCOUNT_PASSWORD_CHANGED_EVENT,
  occurredAt: new Date(),
  payload: { userId: user.id, email: user.email, name: profile.instance.name },
});

// apps/backend/src/modules/account/account.module.ts: register the module's templates and listeners
onModuleInit(): void {
  this.mailTemplates.register(accountMailTemplates);
  this.eventBus.subscribe<AccountPasswordChangedEvent>(ACCOUNT_PASSWORD_CHANGED_EVENT, {
    handle: (event) => this.mailListener.onPasswordChanged(event),
  });
}
```

## Reference (example paths)

- `packages/shared/src/events/domain-event.ts`
- `modules/account/src/app/event/account-password-changed.event.ts`
- `modules/account/src/app/use-case/change-password.use-case.ts`
- `modules/account/src/app/use-case/__tests__/mock/fake-event-publisher.provider.ts`
- `apps/backend/src/shared/events/in-process-event-bus.service.ts`
- `apps/backend/src/modules/notification/provider/mail-template-registry.provider.ts`
- `apps/backend/src/modules/account/account.module.ts`
- `apps/backend/src/modules/account/listener/account-mail.listener.ts`
- `apps/backend/src/modules/account/messages/pt-BR.json`
