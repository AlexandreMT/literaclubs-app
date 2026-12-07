import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { DbModule } from './db/db.module';
import { SharedModule } from './shared/shared.module';
import { AccountModule } from './modules/account';
import { AccessModule } from './modules/access';
import { NotificationModule } from './modules/notification';
import { CatalogModule } from './modules/catalog/catalog.module';

@Module({
  imports: [
    CatalogModule,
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
