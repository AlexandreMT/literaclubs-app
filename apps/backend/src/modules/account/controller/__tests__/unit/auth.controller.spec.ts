import {
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  ConfirmEmailChange,
  CreateUser,
  CreateUserErrors,
  SignIn,
  SignInErrors,
} from '@literaclubs/account';
import { Result } from '@literaclubs/shared';
import { PrismaService } from '../../../../../db/prisma.service';
import { BcryptPasswordCrypto } from '../../../provider/bcrypt-password-crypto.provider';
import { AccountDirectoryPrisma } from '../../../provider/account-directory.prisma';
import { CryptoSecureToken } from '../../../provider/crypto-secure-token.provider';
import { EmailChangePrisma } from '../../../provider/email-change.prisma';
import { PasswordPrisma } from '../../../provider/password.prisma';
import { ProfilePrisma } from '../../../provider/profile.prisma';
import { UserPrisma } from '../../../provider/user.prisma';
import { AuthController } from '../../auth.controller';

const USER = {
  id: 'user-1',
  name: 'Ana Souza',
  email: 'ana.souza@exemplo.com',
  locale: 'en' as const,
};
const BODY = { name: USER.name, email: USER.email, password: '#Senha123' };
const CREDENTIALS = { email: USER.email, password: '#Senha123' };

describe('AuthController', () => {
  let controller: AuthController;
  let sign: jest.Mock;
  let decode: jest.Mock;
  let findByIds: jest.Mock;

  beforeEach(() => {
    sign = jest.fn().mockReturnValue('signed-token');
    decode = jest.fn();
    findByIds = jest.fn();
    controller = new AuthController(
      {} as UserPrisma,
      {} as PasswordPrisma,
      {} as ProfilePrisma,
      {} as BcryptPasswordCrypto,
      {} as PrismaService,
      { sign, decode } as unknown as JwtService,
      {} as EmailChangePrisma,
      {} as CryptoSecureToken,
      { findByIds } as unknown as AccountDirectoryPrisma,
    );
  });

  afterEach(() => jest.restoreAllMocks());

  test('signUp answers the created user', async () => {
    jest
      .spyOn(CreateUser.prototype, 'execute')
      .mockResolvedValue(Result.ok(USER));
    expect(await controller.signUp(BODY)).toEqual(USER);
  });

  test('signUp forwards Accept-Language resolved locale when body.locale is omitted', async () => {
    const execute = jest
      .spyOn(CreateUser.prototype, 'execute')
      .mockResolvedValue(Result.ok({ ...USER, locale: 'es' }));
    await controller.signUp(BODY, 'es-ES,en;q=0.7');
    expect(execute).toHaveBeenCalledWith({
      id: expect.any(String),
      name: BODY.name,
      email: BODY.email,
      password: BODY.password,
      locale: 'es',
    });
  });

  test('signUp forwards explicit body.locale instead of Accept-Language header', async () => {
    const execute = jest
      .spyOn(CreateUser.prototype, 'execute')
      .mockResolvedValue(Result.ok({ ...USER, locale: 'pt-BR' }));
    await controller.signUp({ ...BODY, locale: 'pt-BR' }, 'es-ES,en;q=0.7');
    expect(execute).toHaveBeenCalledWith({
      id: expect.any(String),
      name: BODY.name,
      email: BODY.email,
      password: BODY.password,
      locale: 'pt-BR',
    });
  });

  test('signUp maps INVALID_APP_LOCALE to 400', async () => {
    jest
      .spyOn(CreateUser.prototype, 'execute')
      .mockResolvedValue(Result.fail('INVALID_APP_LOCALE'));
    await expect(
      controller.signUp({ ...BODY, locale: 'fr' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  test('signUp maps EMAIL_ALREADY_IN_USE to 409', async () => {
    jest
      .spyOn(CreateUser.prototype, 'execute')
      .mockResolvedValue(Result.fail(CreateUserErrors.EMAIL_ALREADY_IN_USE));
    await expect(controller.signUp(BODY)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  test('signUp maps any other code to 400', async () => {
    jest
      .spyOn(CreateUser.prototype, 'execute')
      .mockResolvedValue(Result.fail('WEAK_PASSWORD'));
    await expect(controller.signUp(BODY)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  test('signIn maps INVALID_CREDENTIALS to 401', async () => {
    jest
      .spyOn(SignIn.prototype, 'execute')
      .mockResolvedValue(Result.fail(SignInErrors.INVALID_CREDENTIALS));
    await expect(controller.signIn(CREDENTIALS)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  test('signIn maps PROFILE_MISSING to 500', async () => {
    jest
      .spyOn(SignIn.prototype, 'execute')
      .mockResolvedValue(Result.fail(SignInErrors.PROFILE_MISSING));
    await expect(controller.signIn(CREDENTIALS)).rejects.toBeInstanceOf(
      InternalServerErrorException,
    );
  });

  test('signIn maps any other code to 400', async () => {
    jest
      .spyOn(SignIn.prototype, 'execute')
      .mockResolvedValue(Result.fail('SOMETHING_ELSE'));
    await expect(controller.signIn(CREDENTIALS)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  test('signIn signs { sub, name, email } and answers the token with the user including locale', async () => {
    jest.spyOn(SignIn.prototype, 'execute').mockResolvedValue(Result.ok(USER));
    const res = await controller.signIn(CREDENTIALS);
    expect(res).toEqual({
      accessToken: 'signed-token',
      user: USER,
    });
    expect(res.user.locale).toBe('en');
    expect(sign).toHaveBeenCalledWith({
      sub: USER.id,
      name: USER.name,
      email: USER.email,
    });
  });

  test('confirmEmailChange answers the user id', async () => {
    jest
      .spyOn(ConfirmEmailChange.prototype, 'execute')
      .mockResolvedValue(Result.ok({ userId: USER.id }));
    expect(await controller.confirmEmailChange({ token: 't' })).toEqual({
      userId: USER.id,
    });
  });

  test('confirmEmailChange maps EMAIL_CHANGE_LINK_INVALID to 400', async () => {
    jest
      .spyOn(ConfirmEmailChange.prototype, 'execute')
      .mockResolvedValue(Result.fail('EMAIL_CHANGE_LINK_INVALID'));
    await expect(
      controller.confirmEmailChange({ token: 't' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  test('confirmEmailChange maps EMAIL_ALREADY_IN_USE to 409', async () => {
    jest
      .spyOn(ConfirmEmailChange.prototype, 'execute')
      .mockResolvedValue(Result.fail('EMAIL_ALREADY_IN_USE'));
    await expect(
      controller.confirmEmailChange({ token: 't' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  test('confirmEmailChange maps an unknown code to 500', async () => {
    jest
      .spyOn(ConfirmEmailChange.prototype, 'execute')
      .mockResolvedValue(Result.fail('boom'));
    await expect(
      controller.confirmEmailChange({ token: 't' }),
    ).rejects.toBeInstanceOf(InternalServerErrorException);
  });

  describe('refreshToken', () => {
    const NOW_S = Math.floor(Date.now() / 1000);

    test('signs the current name and e-mail keeping the remaining lifetime', async () => {
      decode.mockReturnValue({ exp: NOW_S + 600 });
      findByIds.mockResolvedValue(
        Result.ok([{ ...USER, createdAt: '2026-01-01T00:00:00.000Z' }]),
      );
      expect(await controller.refreshToken(USER, 'Bearer abc')).toEqual({
        accessToken: 'signed-token',
      });
      expect(decode).toHaveBeenCalledWith('abc');
      expect(findByIds).toHaveBeenCalledWith([USER.id]);
      const [payload, options] = sign.mock.calls[0];
      expect(payload).toEqual({
        sub: USER.id,
        name: USER.name,
        email: USER.email,
      });
      expect(options.expiresIn).toBeGreaterThan(595);
      expect(options.expiresIn).toBeLessThanOrEqual(600);
    });

    test('answers 401 ACCOUNT_NOT_FOUND for a missing or soft-deleted account', async () => {
      decode.mockReturnValue({ exp: NOW_S + 600 });
      findByIds.mockResolvedValue(Result.ok([]));
      await expect(
        controller.refreshToken(USER, 'Bearer abc'),
      ).rejects.toBeInstanceOf(UnauthorizedException);
      expect(sign).not.toHaveBeenCalled();
    });

    test('answers 401 when the token has already expired or has no exp', async () => {
      findByIds.mockResolvedValue(
        Result.ok([{ ...USER, createdAt: '2026-01-01T00:00:00.000Z' }]),
      );
      decode.mockReturnValue({ exp: NOW_S - 1 });
      await expect(
        controller.refreshToken(USER, 'Bearer abc'),
      ).rejects.toBeInstanceOf(UnauthorizedException);
      decode.mockReturnValue({});
      await expect(
        controller.refreshToken(USER, 'Bearer abc'),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    test('maps a failed read to 500', async () => {
      decode.mockReturnValue({ exp: NOW_S + 600 });
      findByIds.mockResolvedValue(Result.fail('connection refused'));
      await expect(
        controller.refreshToken(USER, 'Bearer abc'),
      ).rejects.toBeInstanceOf(InternalServerErrorException);
    });
  });
});
