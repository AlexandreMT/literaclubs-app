import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Headers,
  HttpCode,
  InternalServerErrorException,
  Logger,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiInternalServerErrorResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import {
  ConfirmEmailChange,
  ConfirmEmailChangeErrors,
  CreateUser,
  CreateUserErrors,
  SignIn,
  SignInErrors,
  UserErrors,
} from '@literaclubs/account';
import type { AuthenticatedUser } from '@literaclubs/shared';
import { PrismaService } from '../../../db/prisma.service';
import { CurrentUser, Public } from '../../../shared/decorators';
import { ApiErrorResponse, unexpectedError } from '../../../shared/errors';
import { resolveRequestLocale } from '../../../shared/http';
import { JwtPayload } from '../../../shared/types/jwt-payload.type';
import { AccountDirectoryPrisma } from '../provider/account-directory.prisma';
import { BcryptPasswordCrypto } from '../provider/bcrypt-password-crypto.provider';
import { CryptoSecureToken } from '../provider/crypto-secure-token.provider';
import { EmailChangePrisma } from '../provider/email-change.prisma';
import { PasswordPrisma } from '../provider/password.prisma';
import { ProfilePrisma } from '../provider/profile.prisma';
import { UserPrisma } from '../provider/user.prisma';
import { ConfirmEmailChangeBody, SignInBody, SignUpBody } from './auth.request';
import {
  ConfirmEmailChangeResponse,
  SessionTokenResponse,
  SignInResponse,
  UserResponse,
} from './auth.response';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(
    private readonly userPrisma: UserPrisma,
    private readonly passwordPrisma: PasswordPrisma,
    private readonly profilePrisma: ProfilePrisma,
    private readonly passwordCrypto: BcryptPasswordCrypto,
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly emailChangePrisma: EmailChangePrisma,
    private readonly secureToken: CryptoSecureToken,
    private readonly accountDirectory: AccountDirectoryPrisma,
  ) {}

  @Public()
  @Post('sign-up')
  @HttpCode(201)
  @ApiOperation({
    summary: 'Create an account with name, e-mail and a strong password',
  })
  @ApiCreatedResponse({ type: UserResponse })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description:
      'Invalid input: error codes such as INVALID_EMAIL, NAME_TOO_SHORT, WEAK_PASSWORD, INVALID_APP_LOCALE',
  })
  @ApiConflictResponse({
    type: ApiErrorResponse,
    description: 'EMAIL_ALREADY_IN_USE',
  })
  @ApiInternalServerErrorResponse({
    type: ApiErrorResponse,
    description: 'Unexpected error',
  })
  async signUp(
    @Body() body: SignUpBody,
    @Headers('accept-language') acceptLanguage?: string,
  ): Promise<UserResponse> {
    const locale =
      body?.locale !== undefined
        ? body.locale
        : resolveRequestLocale(acceptLanguage);
    const result = await new CreateUser(
      this.userPrisma,
      this.passwordPrisma,
      this.profilePrisma,
      this.passwordCrypto,
      this.prisma,
    ).execute({
      id: randomUUID(),
      name: body?.name,
      email: body?.email,
      password: body?.password,
      locale,
    });
    if (result.isFailure) {
      const errors = result.errors ?? [];
      if (errors.includes(CreateUserErrors.EMAIL_ALREADY_IN_USE)) {
        throw new ConflictException(CreateUserErrors.EMAIL_ALREADY_IN_USE);
      }
      throw new BadRequestException(errors);
    }
    return result.instance;
  }

  @Public()
  @Post('sign-in')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Sign in with e-mail and password and receive an access token',
  })
  @ApiOkResponse({ type: SignInResponse })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: 'Unmapped error codes',
  })
  @ApiUnauthorizedResponse({
    type: ApiErrorResponse,
    description: 'INVALID_CREDENTIALS',
  })
  @ApiInternalServerErrorResponse({
    type: ApiErrorResponse,
    description: 'Unexpected error',
  })
  async signIn(@Body() body: SignInBody): Promise<SignInResponse> {
    const result = await new SignIn(
      this.userPrisma,
      this.passwordPrisma,
      this.profilePrisma,
      this.passwordCrypto,
    ).execute({
      email: body?.email,
      password: body?.password,
    });
    if (result.isFailure) {
      const errors = result.errors ?? [];
      if (errors.includes(SignInErrors.INVALID_CREDENTIALS)) {
        throw new UnauthorizedException(SignInErrors.INVALID_CREDENTIALS);
      }
      if (errors.includes(SignInErrors.PROFILE_MISSING)) {
        this.logger.error(
          'Sign-in found no profile for an existing user (PROFILE_MISSING)',
        );
        throw new InternalServerErrorException();
      }
      throw new BadRequestException(errors);
    }
    const user = result.instance;
    const payload = {
      sub: user.id,
      name: user.name,
      email: user.email,
    } satisfies JwtPayload;
    return { accessToken: this.jwtService.sign(payload), user };
  }

  @Public()
  @Post('email-change/confirm')
  @HttpCode(200)
  @ApiOperation({
    summary:
      'Confirm an e-mail change with the token from the link sent by e-mail',
  })
  @ApiOkResponse({ type: ConfirmEmailChangeResponse })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description:
      'EMAIL_CHANGE_LINK_INVALID: the link is unknown, expired, already used or replaced',
  })
  @ApiConflictResponse({
    type: ApiErrorResponse,
    description: 'EMAIL_ALREADY_IN_USE: the address was taken meanwhile',
  })
  @ApiInternalServerErrorResponse({
    type: ApiErrorResponse,
    description: 'Unexpected error',
  })
  async confirmEmailChange(
    @Body() body: ConfirmEmailChangeBody,
  ): Promise<ConfirmEmailChangeResponse> {
    const result = await new ConfirmEmailChange(
      this.userPrisma,
      this.emailChangePrisma,
      this.secureToken,
      this.prisma,
    ).execute({ token: body?.token });
    if (result.isFailure) {
      const errors = result.errors ?? [];
      if (errors.includes(ConfirmEmailChangeErrors.EMAIL_ALREADY_IN_USE)) {
        throw new ConflictException(
          ConfirmEmailChangeErrors.EMAIL_ALREADY_IN_USE,
        );
      }
      if (errors.includes(ConfirmEmailChangeErrors.EMAIL_CHANGE_LINK_INVALID)) {
        throw new BadRequestException(
          ConfirmEmailChangeErrors.EMAIL_CHANGE_LINK_INVALID,
        );
      }
      throw unexpectedError(
        this.logger,
        'Could not confirm the e-mail change',
        errors,
      );
    }
    return { userId: result.instance.userId };
  }

  @Post('token')
  @HttpCode(200)
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'Exchange the current access token for one with the current name and e-mail and the same expiry',
  })
  @ApiOkResponse({ type: SessionTokenResponse })
  @ApiUnauthorizedResponse({
    type: ApiErrorResponse,
    description:
      'Missing, invalid or expired token, or ACCOUNT_NOT_FOUND for a missing or deleted account',
  })
  @ApiInternalServerErrorResponse({
    type: ApiErrorResponse,
    description: 'Unexpected error',
  })
  async refreshToken(
    @CurrentUser() user: AuthenticatedUser,
    @Headers('authorization') authorization: string | undefined,
  ): Promise<SessionTokenResponse> {
    const decoded = this.jwtService.decode<{ exp?: number } | null>(
      (authorization ?? '').replace(/^Bearer\s+/i, ''),
    );
    // Saving never extends the session: the new token expires when the old one does.
    const expiresIn =
      typeof decoded?.exp === 'number'
        ? decoded.exp - Math.floor(Date.now() / 1000)
        : 0;
    if (expiresIn <= 0) throw new UnauthorizedException();
    const found = await this.accountDirectory.findByIds([user.id]);
    if (found.isFailure) {
      throw unexpectedError(
        this.logger,
        'Could not read the account',
        found.errors ?? [],
      );
    }
    const account = found.instance[0];
    if (!account) throw new UnauthorizedException(UserErrors.ACCOUNT_NOT_FOUND);
    const payload = {
      sub: account.id,
      name: account.name,
      email: account.email,
    } satisfies JwtPayload;
    return { accessToken: this.jwtService.sign(payload, { expiresIn }) };
  }
}
