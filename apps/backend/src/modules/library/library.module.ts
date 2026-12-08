import { Module } from '@nestjs/common';
import { DbModule } from '../../db/db.module';
import { LibraryController } from './controller/library.controller';
import { LibraryPrisma } from './provider/library.prisma';

@Module({
  imports: [DbModule],
  controllers: [LibraryController],
  providers: [LibraryPrisma],
  exports: [LibraryPrisma],
})
export class LibraryModule {}
