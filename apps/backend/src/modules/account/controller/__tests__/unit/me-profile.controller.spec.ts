import {
  BadRequestException,
  InternalServerErrorException,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ChangeAccountLocale,
  ChangePassword,
  RequestEmailChange,
  UpdateProfile,
} from '@literaclubs/account';
import { AuthenticatedUser, Result } from '@literaclubs/shared';
import { InProcessEventBus } from '../../../../../shared/events';
import { QueuedMailSender } from '../../../../notification';
import { BcryptPasswordCrypto } from '../../../provider/bcrypt-password-crypto.provider';
import { CryptoSecureToken } from '../../../provider/crypto-secure-token.provider';
import { EmailChangePrisma } from '../../../provider/email-change.prisma';
import { MyProfilePrisma } from '../../../provider/my-profile.prisma';
import { PasswordPrisma } from '../../../provider/password.prisma';
import { ProfilePrisma } from '../../../provider/profile.prisma';
import { UserPrisma } from '../../../provider/user.prisma';
import { MeProfileController } from '../../me-profile.controller';

const USER: AuthenticatedUser = {
  id: 'user-1',
  name: 'Helena Duarte',
  email: 'helena@exemplo.com',
};
const PROFILE = {
  id: USER.id,
  name: USER.name,
  email: USER.email,
  bio: null,
  countryCode: null,
  city: null,
  languages: [],
  passwordChangedAt: '2026-12-01T00:00:00.000Z',
};
const ABOUT = { section: 'about', name: 'Helena Duarte', bio: null } as const;
const EMAIL_BODY = {
  newEmail: 'nova@exemplo.com',
  currentPassword: '#Senha123',
};
const PASSWORD_BODY = {
  currentPassword: '#Senha123',
  newPassword: '#Outra1234',
};

describe('MeProfileController', () => {
  let controller: MeProfileController;
  let findById: jest.Mock;

  beforeEach(() => {
    findById = jest.fn().mockResolvedValue(Result.ok(PROFILE));
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    controller = new MeProfileController(
      {} as UserPrisma,
      {} as PasswordPrisma,
      {} as ProfilePrisma,
      {} as EmailChangePrisma,
      { findById } as unknown as MyProfilePrisma,
      {} as BcryptPasswordCrypto,
      {} as CryptoSecureToken,
      {} as QueuedMailSender,
      {} as InProcessEventBus,
      { get: () => 'http://localhost:3000' } as unknown as ConfigService,
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('refuses to start without APP_URL', () => {
    expect(
      () =>
        new MeProfileController(
          {} as UserPrisma,
          {} as PasswordPrisma,
          {} as ProfilePrisma,
          {} as EmailChangePrisma,
          {} as MyProfilePrisma,
          {} as BcryptPasswordCrypto,
          {} as CryptoSecureToken,
          {} as QueuedMailSender,
          {} as InProcessEventBus,
          { get: () => '' } as unknown as ConfigService,
        ),
    ).toThrow('APP_URL');
  });

  describe('getProfile', () => {
    test('answers the profile', async () => {
      expect(await controller.getProfile(USER)).toEqual(PROFILE);
    });

    test('maps a missing profile to 401 ACCOUNT_NOT_FOUND', async () => {
      findById.mockResolvedValue(Result.ok(null));
      await expect(controller.getProfile(USER)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });

    test('maps a failed read to 500', async () => {
      findById.mockResolvedValue(Result.fail('connection refused'));
      await expect(controller.getProfile(USER)).rejects.toBeInstanceOf(
        InternalServerErrorException,
      );
    });
  });

  describe('updateProfile', () => {
    test('answers the profile re-read through the query', async () => {
      jest
        .spyOn(UpdateProfile.prototype, 'execute')
        .mockResolvedValue(Result.ok());
      expect(await controller.updateProfile(ABOUT, USER)).toEqual(PROFILE);
    });

    test('maps ACCOUNT_NOT_FOUND to 401', async () => {
      jest
        .spyOn(UpdateProfile.prototype, 'execute')
        .mockResolvedValue(Result.fail('ACCOUNT_NOT_FOUND'));
      await expect(
        controller.updateProfile(ABOUT, USER),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    test.each([
      'INVALID_PROFILE_SECTION',
      'BIO_TOO_LONG',
      'INVALID_LANGUAGE_CODE',
    ])('maps %s to 400', async (code) => {
      jest
        .spyOn(UpdateProfile.prototype, 'execute')
        .mockResolvedValue(Result.fail(code));
      await expect(
        controller.updateProfile(ABOUT, USER),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    test('maps an unknown code to 500 UNEXPECTED_ERROR', async () => {
      jest
        .spyOn(UpdateProfile.prototype, 'execute')
        .mockResolvedValue(Result.fail('duplicate key value'));
      await expect(controller.updateProfile(ABOUT, USER)).rejects.toMatchObject(
        {
          response: { message: ['UNEXPECTED_ERROR'] },
        },
      );
    });
  });

  describe('requestEmailChange', () => {
    test('answers nothing and builds the link from APP_URL', async () => {
      const execute = jest
        .spyOn(RequestEmailChange.prototype, 'execute')
        .mockResolvedValue(Result.ok());
      await expect(
        controller.requestEmailChange(EMAIL_BODY, USER),
      ).resolves.toBeUndefined();
      expect(execute).toHaveBeenCalledWith({
        userId: USER.id,
        newEmail: EMAIL_BODY.newEmail,
        currentPassword: EMAIL_BODY.currentPassword,
        confirmationUrl: 'http://localhost:3000/confirm-email',
      });
    });

    test('maps ACCOUNT_NOT_FOUND to 401', async () => {
      jest
        .spyOn(RequestEmailChange.prototype, 'execute')
        .mockResolvedValue(Result.fail('ACCOUNT_NOT_FOUND'));
      await expect(
        controller.requestEmailChange(EMAIL_BODY, USER),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    test('maps MAIL_DELIVERY_FAILED to 503', async () => {
      jest
        .spyOn(RequestEmailChange.prototype, 'execute')
        .mockResolvedValue(Result.fail('MAIL_DELIVERY_FAILED'));
      await expect(
        controller.requestEmailChange(EMAIL_BODY, USER),
      ).rejects.toBeInstanceOf(ServiceUnavailableException);
    });

    test.each(['INVALID_CURRENT_PASSWORD', 'INVALID_EMAIL', 'EMAIL_UNCHANGED'])(
      'maps %s to 400, never 401',
      async (code) => {
        jest
          .spyOn(RequestEmailChange.prototype, 'execute')
          .mockResolvedValue(Result.fail(code));
        await expect(
          controller.requestEmailChange(EMAIL_BODY, USER),
        ).rejects.toBeInstanceOf(BadRequestException);
      },
    );

    test('maps an unknown code to 500', async () => {
      jest
        .spyOn(RequestEmailChange.prototype, 'execute')
        .mockResolvedValue(Result.fail('boom'));
      await expect(
        controller.requestEmailChange(EMAIL_BODY, USER),
      ).rejects.toBeInstanceOf(InternalServerErrorException);
    });
  });

  describe('changeLocale', () => {
    test('answers nothing and forwards userId and locale', async () => {
      const execute = jest
        .spyOn(ChangeAccountLocale.prototype, 'execute')
        .mockResolvedValue(Result.ok());
      await expect(
        controller.changeLocale({ locale: 'es' }, USER),
      ).resolves.toBeUndefined();
      expect(execute).toHaveBeenCalledWith({
        userId: USER.id,
        locale: 'es',
      });
    });

    test('maps INVALID_APP_LOCALE to 400', async () => {
      jest
        .spyOn(ChangeAccountLocale.prototype, 'execute')
        .mockResolvedValue(Result.fail('INVALID_APP_LOCALE'));
      await expect(
        controller.changeLocale({ locale: 'fr' }, USER),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    test('maps ACCOUNT_NOT_FOUND to 401', async () => {
      jest
        .spyOn(ChangeAccountLocale.prototype, 'execute')
        .mockResolvedValue(Result.fail('ACCOUNT_NOT_FOUND'));
      await expect(
        controller.changeLocale({ locale: 'es' }, USER),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    test('maps an unknown code to 500', async () => {
      jest
        .spyOn(ChangeAccountLocale.prototype, 'execute')
        .mockResolvedValue(Result.fail('boom'));
      await expect(
        controller.changeLocale({ locale: 'es' }, USER),
      ).rejects.toBeInstanceOf(InternalServerErrorException);
    });
  });

  describe('changePassword', () => {
    test('answers nothing and forwards valid X-Time-Zone', async () => {
      const execute = jest
        .spyOn(ChangePassword.prototype, 'execute')
        .mockResolvedValue(Result.ok());
      await expect(
        controller.changePassword(PASSWORD_BODY, USER, 'America/Sao_Paulo'),
      ).resolves.toBeUndefined();
      expect(execute).toHaveBeenCalledWith({
        userId: USER.id,
        currentPassword: PASSWORD_BODY.currentPassword,
        newPassword: PASSWORD_BODY.newPassword,
        timeZone: 'America/Sao_Paulo',
      });
    });

    test('forwards timeZone as undefined when header is absent or invalid', async () => {
      const execute = jest
        .spyOn(ChangePassword.prototype, 'execute')
        .mockResolvedValue(Result.ok());
      await controller.changePassword(PASSWORD_BODY, USER, undefined);
      await controller.changePassword(PASSWORD_BODY, USER, 'Mars/Olympus');
      expect(execute).toHaveBeenNthCalledWith(1, {
        userId: USER.id,
        currentPassword: PASSWORD_BODY.currentPassword,
        newPassword: PASSWORD_BODY.newPassword,
        timeZone: undefined,
      });
      expect(execute).toHaveBeenNthCalledWith(2, {
        userId: USER.id,
        currentPassword: PASSWORD_BODY.currentPassword,
        newPassword: PASSWORD_BODY.newPassword,
        timeZone: undefined,
      });
    });

    test('maps ACCOUNT_NOT_FOUND to 401', async () => {
      jest
        .spyOn(ChangePassword.prototype, 'execute')
        .mockResolvedValue(Result.fail('ACCOUNT_NOT_FOUND'));
      await expect(
        controller.changePassword(PASSWORD_BODY, USER),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    test.each([
      'INVALID_CURRENT_PASSWORD',
      'PASSWORD_UNCHANGED',
      'WEAK_PASSWORD',
    ])('maps %s to 400', async (code) => {
      jest
        .spyOn(ChangePassword.prototype, 'execute')
        .mockResolvedValue(Result.fail(code));
      await expect(
        controller.changePassword(PASSWORD_BODY, USER),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    test('maps an unknown code to 500', async () => {
      jest
        .spyOn(ChangePassword.prototype, 'execute')
        .mockResolvedValue(Result.fail('boom'));
      await expect(
        controller.changePassword(PASSWORD_BODY, USER),
      ).rejects.toBeInstanceOf(InternalServerErrorException);
    });
  });
});
