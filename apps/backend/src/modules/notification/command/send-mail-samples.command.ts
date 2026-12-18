import 'dotenv/config';
import { INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import {
  APP_LOCALES,
  AppLocale,
  type AppLocaleCode,
  Result,
} from '@literaclubs/shared';
import { AppModule } from '../../../app.module';
import { MailTemplateRegistry } from '../provider/mail-template-registry.provider';
import { QueuedMailSender } from '../provider/queued-mail-sender.provider';

const DEFAULT_RECIPIENT = 'amostras@literaclubs.local';

export type SendMailSamplesOutput = { queued: number };

/** Queues every registered template with its sample params for this address, to preview them in Mailpit. */
export async function sendMailSamples(
  app: INestApplicationContext,
  to: string,
  localeArg?: string,
): Promise<Result<SendMailSamplesOutput>> {
  let locales: readonly AppLocaleCode[] = APP_LOCALES;
  if (localeArg !== undefined) {
    const parsed = AppLocale.tryCreate(localeArg);
    if (parsed.isFailure) return Result.fail(parsed.errors);
    locales = [parsed.instance.value];
  }

  const registry = app.get(MailTemplateRegistry, { strict: false });
  const sender = app.get(QueuedMailSender, { strict: false });

  let queued = 0;
  for (const locale of locales) {
    for (const { template, params } of registry.samples()) {
      const sent = await sender.send({ to, template, locale, params });
      if (sent.isFailure) return Result.fail(sent.errors);
      queued += 1;
    }
  }
  return Result.ok({ queued });
}

async function main(): Promise<void> {
  const to = process.argv[2] ?? DEFAULT_RECIPIENT;
  const locale = process.argv[3];
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });
  try {
    const result = await sendMailSamples(app, to, locale);
    if (result.isFailure) {
      console.error(JSON.stringify({ errors: result.errors }));
      process.exitCode = 1;
    } else {
      console.log(JSON.stringify(result.instance));
    }
  } finally {
    await app.close();
  }
}

if (require.main === module) {
  main().catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  });
}
