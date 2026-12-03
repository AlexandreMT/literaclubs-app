import { Module } from '@nestjs/common';
import { DbModule } from '../../db/db.module';
import { AuthController } from './controller/auth.controller';
import { AccountDirectoryPrisma } from './provider/account-directory.prisma';
import { BcryptPasswordCrypto } from './provider/bcrypt-password-crypto.provider';
import { PasswordPrisma } from './provider/password.prisma';
import { ProfilePrisma } from './provider/profile.prisma';
import { UserPrisma } from './provider/user.prisma';

@Module({
  imports: [DbModule],
  controllers: [AuthController],
  providers: [
    UserPrisma,
    PasswordPrisma,
    ProfilePrisma,
    BcryptPasswordCrypto,
    AccountDirectoryPrisma,
  ],
  exports: [
    UserPrisma,
    PasswordPrisma,
    ProfilePrisma,
    BcryptPasswordCrypto,
    AccountDirectoryPrisma,
  ],
})
export class AuthModule {}
