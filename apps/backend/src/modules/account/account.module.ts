import { Module } from '@nestjs/common';
import { DbModule } from '../../db/db.module';
import { NotificationModule } from '../notification/notification.module';
import { AuthController } from './controller/auth.controller';
import { MeProfileController } from './controller/me-profile.controller';
import { AccountDirectoryPrisma } from './provider/account-directory.prisma';
import { BcryptPasswordCrypto } from './provider/bcrypt-password-crypto.provider';
import { CryptoSecureToken } from './provider/crypto-secure-token.provider';
import { EmailChangePrisma } from './provider/email-change.prisma';
import { MyProfilePrisma } from './provider/my-profile.prisma';
import { PasswordPrisma } from './provider/password.prisma';
import { ProfilePrisma } from './provider/profile.prisma';
import { UserPrisma } from './provider/user.prisma';

@Module({
  imports: [DbModule, NotificationModule],
  controllers: [AuthController, MeProfileController],
  providers: [
    UserPrisma,
    PasswordPrisma,
    ProfilePrisma,
    BcryptPasswordCrypto,
    AccountDirectoryPrisma,
    EmailChangePrisma,
    MyProfilePrisma,
    CryptoSecureToken,
  ],
  exports: [
    UserPrisma,
    PasswordPrisma,
    ProfilePrisma,
    BcryptPasswordCrypto,
    AccountDirectoryPrisma,
    EmailChangePrisma,
    MyProfilePrisma,
    CryptoSecureToken,
  ],
})
export class AccountModule {}
