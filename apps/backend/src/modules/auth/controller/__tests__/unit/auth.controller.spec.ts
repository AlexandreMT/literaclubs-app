import {
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  CreateUser,
  CreateUserErrors,
  SignIn,
  SignInErrors,
} from '@literaclubs/auth';
import { Result } from '@literaclubs/shared';
import { PrismaService } from '../../../../../db/prisma.service';
import { BcryptPasswordCrypto } from '../../../provider/bcrypt-password-crypto.provider';
import { PasswordPrisma } from '../../../provider/password.prisma';
import { ProfilePrisma } from '../../../provider/profile.prisma';
import { UserPrisma } from '../../../provider/user.prisma';
import { AuthController } from '../../auth.controller';

const USER = {
  id: 'user-1',
  name: 'Ana Souza',
  email: 'ana.souza@exemplo.com',
};
const BODY = { name: USER.name, email: USER.email, password: '#Senha123' };
const CREDENTIALS = { email: USER.email, password: '#Senha123' };

describe('AuthController', () => {
  let controller: AuthController;
  let sign: jest.Mock;

  beforeEach(() => {
    sign = jest.fn().mockReturnValue('signed-token');
    controller = new AuthController(
      {} as UserPrisma,
      {} as PasswordPrisma,
      {} as ProfilePrisma,
      {} as BcryptPasswordCrypto,
      {} as PrismaService,
      { sign } as unknown as JwtService,
    );
  });

  afterEach(() => jest.restoreAllMocks());

  test('signUp answers the created user', async () => {
    jest
      .spyOn(CreateUser.prototype, 'execute')
      .mockResolvedValue(Result.ok(USER));
    expect(await controller.signUp(BODY)).toEqual(USER);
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

  test('signIn signs { sub, name, email } and answers the token with the user', async () => {
    jest.spyOn(SignIn.prototype, 'execute').mockResolvedValue(Result.ok(USER));
    expect(await controller.signIn(CREDENTIALS)).toEqual({
      accessToken: 'signed-token',
      user: USER,
    });
    expect(sign).toHaveBeenCalledWith({
      sub: USER.id,
      name: USER.name,
      email: USER.email,
    });
  });
});
