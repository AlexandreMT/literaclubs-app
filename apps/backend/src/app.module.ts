import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { DbModule } from './db/db.module';
import { SharedModule } from './shared/shared.module';
import { AccountModule } from './modules/account/account.module';
import { AccessModule } from './modules/access/access.module';
import { NotificationModule } from './modules/notification/notification.module';

@Module({
  imports: [
    AccessModule,
    AccountModule,
    NotificationModule,
    SharedModule,
    DbModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
