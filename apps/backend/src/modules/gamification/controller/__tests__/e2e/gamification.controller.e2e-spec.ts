import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../../../../../app.module';
import { applyApiPrefix } from '../../../../../shared/http/api-prefix.config';
import { JwtPayload } from '../../../../../shared/types/jwt-payload.type';

// Routes answer under /api/v1, as in main.ts. Needs what the app needs to start: Postgres running and JWT_SECRET in .env.
describe('GamificationController (e2e)', () => {
  let app: INestApplication<App>;
  let token: string;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    applyApiPrefix(app);
    await app.init();
    const payload: JwtPayload = {
      sub: 'e2e-user',
      name: 'E2E User',
      email: 'e2e@example.com',
    };
    token = app.get(JwtService).sign(payload);
  });

  afterEach(async () => {
    await app.close();
  });

  it('GET /api/v1/gamification refuses a request without a token', () => {
    return request(app.getHttpServer()).get('/api/v1/gamification').expect(401);
  });

  it('GET /api/v1/gamification answers the example payload with a token', () => {
    return request(app.getHttpServer())
      .get('/api/v1/gamification')
      .set('Authorization', `Bearer ${token}`)
      .expect(200)
      .expect({
        module: 'gamification',
        message: 'gamification endpoint is working',
      });
  });
});
