import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { readJwtSecret } from './auth/jwt-secret.config';
import { JwtStrategy } from './auth/jwt.strategy';
import { JwtGuard } from './auth/jwt.guard';
import { InProcessEventBus } from './events/in-process-event-bus.service';
import { JOB_QUEUE } from './queue/job-queue.provider';
import { PgBossJobQueue } from './queue/pg-boss-job-queue.provider';

@Global()
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: readJwtSecret(configService),
        signOptions: { expiresIn: '7d' },
      }),
    }),
  ],
  providers: [
    JwtStrategy,
    JwtGuard,
    InProcessEventBus,
    PgBossJobQueue,
    { provide: JOB_QUEUE, useExisting: PgBossJobQueue },
    { provide: APP_GUARD, useClass: JwtGuard },
  ],
  exports: [JwtModule, JwtGuard, InProcessEventBus, JOB_QUEUE],
})
export class SharedModule {}
