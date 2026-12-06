import {
  BadRequestException,
  InternalServerErrorException,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ChangePassword,
  RequestEmailChange,
  UpdateProfile,
} from '@literaclubs/account';
import { AuthenticatedUser, Result } from '@literaclubs/shared';
import { SmtpMailSender } from '../../../../notification';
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
  let warn: jest.SpyInstance;

  beforeEach(() => {
    findById = jest.fn().mockResolvedValue(Result.ok(PROFILE));
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    controller = new MeProfileController(
      {} as UserPrisma,
      {} as PasswordPrisma,
      {} as ProfilePrisma,
      {} as EmailChangePrisma,
      { findById } as unknown as MyProfilePrisma,
      {} as BcryptPasswordCrypto,
      {} as CryptoSecureToken,
      {} as SmtpMailSender,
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
          {} as SmtpMailSender,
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
        .mockResolvedValue(Result.ok({ noticeDelivered: true }));
      await expect(
        controller.requestEmailChange(EMAIL_BODY, USER),
      ).resolves.toBeUndefined();
      expect(execute).toHaveBeenCalledWith({
        userId: USER.id,
        newEmail: EMAIL_BODY.newEmail,
        currentPassword: EMAIL_BODY.currentPassword,
        confirmationUrl: 'http://localhost:3000/confirm-email',
      });
      expect(warn).not.toHaveBeenCalled();
    });

    test('warns without naming a recipient when the notice was not delivered', async () => {
      jest
        .spyOn(RequestEmailChange.prototype, 'execute')
        .mockResolvedValue(Result.ok({ noticeDelivered: false }));
      await controller.requestEmailChange(EMAIL_BODY, USER);
      expect(warn).toHaveBeenCalledTimes(1);
      const message = String(warn.mock.calls[0][0]);
      expect(message).toContain(USER.id);
      expect(message).not.toContain('exemplo.com');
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

  describe('changePassword', () => {
    test('answers nothing', async () => {
      jest
        .spyOn(ChangePassword.prototype, 'execute')
        .mockResolvedValue(Result.ok({ noticeDelivered: true }));
      await expect(
        controller.changePassword(PASSWORD_BODY, USER),
      ).resolves.toBeUndefined();
      expect(warn).not.toHaveBeenCalled();
    });

    test('warns when the notice was not delivered', async () => {
      jest
        .spyOn(ChangePassword.prototype, 'execute')
        .mockResolvedValue(Result.ok({ noticeDelivered: false }));
      await controller.changePassword(PASSWORD_BODY, USER);
      expect(warn).toHaveBeenCalledTimes(1);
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
