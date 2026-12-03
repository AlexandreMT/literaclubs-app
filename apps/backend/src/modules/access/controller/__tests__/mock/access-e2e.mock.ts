import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import type { SystemRoleKey } from '@literaclubs/access';
import { AppModule } from '../../../../../app.module';
import { PrismaService } from '../../../../../db/prisma.service';
import { ApiExceptionFilter } from '../../../../../shared/errors/api-exception.filter';
import { applyApiPrefix } from '../../../../../shared/http/api-prefix.config';

const RUN = Date.now();
const PASSWORD = '#Senha123';
// PersonName takes letters only, so the label goes in the e-mail, not in the name.
const NAME = 'Pessoa Teste';

export type TestAccount = {
  id: string;
  email: string;
  name: string;
  token: string;
};

/** The app as main.ts builds it: the error filter (bodies carry `details`) and the /api/v1 prefix. */
export async function createE2eApp(): Promise<INestApplication<App>> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app = moduleRef.createNestApplication<INestApplication<App>>();
  app.useGlobalFilters(new ApiExceptionFilter());
  applyApiPrefix(app);
  await app.init();
  return app;
}

/** Signs up and signs in through the API, with the e-mail `e2e.<run>.<label>@exemplo.com`. */
export async function createTestAccount(
  app: INestApplication<App>,
  label: string,
): Promise<TestAccount> {
  const name = NAME;
  const email = `e2e.${RUN}.${label}@exemplo.com`;
  const signUp = await request(app.getHttpServer())
    .post('/api/v1/auth/sign-up')
    .send({ name, email, password: PASSWORD })
    .expect(201);
  const signIn = await request(app.getHttpServer())
    .post('/api/v1/auth/sign-in')
    .send({ email, password: PASSWORD })
    .expect(200);
  return {
    id: String(signUp.body.id),
    email,
    name,
    token: String(signIn.body.accessToken),
  };
}

/** Gives the account the active system role with this key, assigned by the system. */
export async function grantRoleByKey(
  prisma: PrismaService,
  accountId: string,
  key: SystemRoleKey,
): Promise<void> {
  const role = await prisma.client.role.findFirstOrThrow({
    where: { key, deletedAt: null },
    select: { id: true },
  });
  await prisma.client.accountRole.create({
    data: {
      id: randomUUID(),
      accountId,
      roleId: role.id,
      assignedAt: new Date(),
      assignedBy: null,
    },
  });
}

/** Deletes only what a suite created: its assignments, the change log about it, its roles and its accounts. */
export async function cleanupAccess(
  prisma: PrismaService,
  ids: { accountIds: string[]; roleIds?: string[] },
): Promise<void> {
  const { accountIds, roleIds = [] } = ids;
  const touched = [...accountIds, ...roleIds];
  await prisma.client.accountRole.deleteMany({
    where: {
      OR: [{ accountId: { in: accountIds } }, { roleId: { in: roleIds } }],
    },
  });
  await prisma.client.accessChange.deleteMany({
    where: {
      OR: [{ actorId: { in: touched } }, { targetId: { in: touched } }],
    },
  });
  await prisma.client.role.deleteMany({ where: { id: { in: roleIds } } });
  await prisma.client.user.deleteMany({ where: { id: { in: accountIds } } });
}
