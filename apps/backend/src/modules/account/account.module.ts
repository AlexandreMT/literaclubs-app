import { Module, OnModuleInit } from '@nestjs/common';
import {
  ACCOUNT_EMAIL_CHANGE_REQUESTED_EVENT,
  ACCOUNT_PASSWORD_CHANGED_EVENT,
  type AccountEmailChangeRequestedEvent,
  type AccountPasswordChangedEvent,
} from '@literaclubs/account';
import { DbModule } from '../../db/db.module';
import { InProcessEventBus } from '../../shared/events';
import {
  type LocalizedMailTemplates,
  MailTemplateRegistry,
  NotificationModule,
} from '../notification';
import { AuthController } from './controller/auth.controller';
import { MeProfileController } from './controller/me-profile.controller';
import { AccountMailListener } from './listener/account-mail.listener';
import accountMailSamples from './mail-samples.json';
import accountMailTemplatesEn from './messages/en.json';
import accountMailTemplatesEs from './messages/es.json';
import accountMailTemplatesPtBr from './messages/pt-BR.json';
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
    AccountMailListener,
  ],
  exports: [AccountDirectoryPrisma],
})
export class AccountModule implements OnModuleInit {
  constructor(
    private readonly mailTemplates: MailTemplateRegistry,
    private readonly eventBus: InProcessEventBus,
    private readonly mailListener: AccountMailListener,
  ) {}

  onModuleInit(): void {
    // JSON imports widen `tone` to string; the registry's type is the contract.
    this.mailTemplates.register(
      {
        'pt-BR': accountMailTemplatesPtBr,
        en: accountMailTemplatesEn,
        es: accountMailTemplatesEs,
      } as LocalizedMailTemplates,
      accountMailSamples,
    );
    this.eventBus.subscribe<AccountPasswordChangedEvent>(
      ACCOUNT_PASSWORD_CHANGED_EVENT,
      { handle: (event) => this.mailListener.onPasswordChanged(event) },
    );
    this.eventBus.subscribe<AccountEmailChangeRequestedEvent>(
      ACCOUNT_EMAIL_CHANGE_REQUESTED_EVENT,
      { handle: (event) => this.mailListener.onEmailChangeRequested(event) },
    );
  }
}
