import { Module } from '@nestjs/common';
import { DbModule } from '../../db/db.module';
import { AuthController } from './controller/auth.controller';
import { BcryptPasswordCrypto } from './provider/bcrypt-password-crypto.provider';
import { PasswordPrisma } from './provider/password.prisma';
import { UserPrisma } from './provider/user.prisma';

@Module({
  imports: [DbModule],
  controllers: [AuthController],
  providers: [UserPrisma, PasswordPrisma, BcryptPasswordCrypto],
  exports: [UserPrisma, PasswordPrisma, BcryptPasswordCrypto],
})
export class AuthModule {}
