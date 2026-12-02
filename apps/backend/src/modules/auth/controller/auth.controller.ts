import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  HttpCode,
  InternalServerErrorException,
  Logger,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiInternalServerErrorResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import {
  CreateUser,
  CreateUserErrors,
  SignIn,
  SignInErrors,
} from '@literaclubs/auth';
import { PrismaService } from '../../../db/prisma.service';
import { Public } from '../../../shared/decorators';
import { ApiErrorResponse } from '../../../shared/errors';
import { JwtPayload } from '../../../shared/types/jwt-payload.type';
import { BcryptPasswordCrypto } from '../provider/bcrypt-password-crypto.provider';
import { PasswordPrisma } from '../provider/password.prisma';
import { ProfilePrisma } from '../provider/profile.prisma';
import { UserPrisma } from '../provider/user.prisma';
import { SignInBody, SignUpBody } from './auth.request';
import { SignInResponse, UserResponse } from './auth.response';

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
      'Invalid input: error codes such as INVALID_EMAIL, NAME_TOO_SHORT, WEAK_PASSWORD',
  })
  @ApiConflictResponse({
    type: ApiErrorResponse,
    description: 'EMAIL_ALREADY_IN_USE',
  })
  @ApiInternalServerErrorResponse({
    type: ApiErrorResponse,
    description: 'Unexpected error',
  })
  async signUp(@Body() body: SignUpBody): Promise<UserResponse> {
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
}
