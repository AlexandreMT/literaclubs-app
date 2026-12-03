import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { DbModule } from './db/db.module';
import { SharedModule } from './shared/shared.module';
import { AuthModule } from './modules/auth/auth.module';
import { AccessModule } from './modules/access/access.module';

@Module({
  imports: [AccessModule, AuthModule, SharedModule, DbModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
