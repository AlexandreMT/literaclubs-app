import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpException,
  Logger,
  Patch,
  Post,
  Put,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiInternalServerErrorResponse,
} from '@nestjs/swagger';
import {
  ChangePassword,
  ChangePasswordErrors,
  RequestEmailChange,
  RequestEmailChangeErrors,
  UpdateProfile,
  UpdateProfileErrors,
  UpdateProfileInput,
  UserErrors,
} from '@literaclubs/auth';
import type { AuthenticatedUser } from '@literaclubs/shared';
import { CurrentUser } from '../../../shared/decorators';
import { ApiErrorResponse, unexpectedError } from '../../../shared/errors';
import { SmtpMailSender } from '../../notification';
import { BcryptPasswordCrypto } from '../provider/bcrypt-password-crypto.provider';
import { CryptoSecureToken } from '../provider/crypto-secure-token.provider';
import { EmailChangePrisma } from '../provider/email-change.prisma';
import { MyProfilePrisma } from '../provider/my-profile.prisma';
import { PasswordPrisma } from '../provider/password.prisma';
import { ProfilePrisma } from '../provider/profile.prisma';
import { UserPrisma } from '../provider/user.prisma';
import {
  ChangePasswordBody,
  RequestEmailChangeBody,
  UpdateProfileBody,
} from './me-profile.request';
import { ProfileResponse } from './me-profile.response';

// Codes the value objects of the profile, e-mail and password answer for invalid input.
const VALUE_OBJECT_CODES = [
  'NAME_TOO_SHORT',
  'NAME_TOO_LONG',
  'MUST_HAVE_FIRST_AND_LAST_NAME',
  'BIO_TOO_SHORT',
  'BIO_TOO_LONG',
  'CITY_TOO_SHORT',
  'CITY_TOO_LONG',
  'INVALID_COUNTRY_CODE',
  'INVALID_LANGUAGE_CODE',
  'TOO_MANY_LANGUAGES',
  'INVALID_EMAIL',
  'WEAK_PASSWORD',
];

const UPDATE_PROFILE_CODES = new Set<string>([
  ...Object.values(UpdateProfileErrors),
  ...VALUE_OBJECT_CODES,
]);
const REQUEST_EMAIL_CHANGE_CODES = new Set<string>([
  ...Object.values(RequestEmailChangeErrors),
  ...VALUE_OBJECT_CODES,
]);
const CHANGE_PASSWORD_CODES = new Set<string>([
  ...Object.values(ChangePasswordErrors),
  ...VALUE_OBJECT_CODES,
]);

@ApiTags('auth')
@ApiBearerAuth()
@Controller('me')
export class MeProfileController {
  private readonly logger = new Logger(MeProfileController.name);
  private readonly confirmationUrl: string;

  constructor(
    private readonly userPrisma: UserPrisma,
    private readonly passwordPrisma: PasswordPrisma,
    private readonly profilePrisma: ProfilePrisma,
    private readonly emailChangePrisma: EmailChangePrisma,
    private readonly myProfilePrisma: MyProfilePrisma,
    private readonly passwordCrypto: BcryptPasswordCrypto,
    private readonly secureToken: CryptoSecureToken,
    private readonly mailSender: SmtpMailSender,
    configService: ConfigService,
  ) {
    const appUrl = configService.get<string>('APP_URL');
    if (!appUrl) {
      throw new Error(
        'APP_URL is missing or empty. Set APP_URL in apps/backend/.env to the frontend address; see apps/backend/.env.example.',
      );
    }
    this.confirmationUrl = `${appUrl.replace(/\/+$/, '')}/confirm-email`;
  }

  @Get('profile')
  @ApiOperation({ summary: 'Get the signed-in person profile' })
  @ApiOkResponse({ type: ProfileResponse })
  @ApiUnauthorizedResponse({
    type: ApiErrorResponse,
    description: 'Missing or invalid token, or ACCOUNT_NOT_FOUND',
  })
  @ApiInternalServerErrorResponse({
    type: ApiErrorResponse,
    description: 'Unexpected error',
  })
  async getProfile(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<ProfileResponse> {
    return this.readProfile(user.id);
  }

  @Patch('profile')
  @ApiOperation({
    summary:
      'Save one section (about or location) of the signed-in person profile',
  })
  @ApiOkResponse({ type: ProfileResponse })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description:
      'Invalid input: INVALID_PROFILE_SECTION, NAME_TOO_SHORT, NAME_TOO_LONG, BIO_TOO_LONG, CITY_TOO_LONG, INVALID_COUNTRY_CODE, INVALID_LANGUAGE_CODE, TOO_MANY_LANGUAGES',
  })
  @ApiUnauthorizedResponse({
    type: ApiErrorResponse,
    description: 'Missing or invalid token, or ACCOUNT_NOT_FOUND',
  })
  @ApiInternalServerErrorResponse({
    type: ApiErrorResponse,
    description: 'Unexpected error',
  })
  async updateProfile(
    @Body() body: UpdateProfileBody,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<ProfileResponse> {
    const result = await new UpdateProfile(this.profilePrisma).execute(
      Object.assign({}, body, { userId: user.id }) as UpdateProfileInput,
    );
    if (result.isFailure) {
      throw this.exceptionOf(
        result.errors ?? [],
        UPDATE_PROFILE_CODES,
        'Could not update the profile',
      );
    }
    return this.readProfile(user.id);
  }

  @Post('email-change')
  @HttpCode(204)
  @ApiOperation({
    summary:
      'Ask to change the account e-mail; the answer is the same whether or not the address has an account',
  })
  @ApiNoContentResponse({ description: 'Request accepted, empty body' })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description:
      'INVALID_CURRENT_PASSWORD, INVALID_EMAIL, EMAIL_UNCHANGED (never 401, which would sign the person out)',
  })
  @ApiUnauthorizedResponse({
    type: ApiErrorResponse,
    description: 'Missing or invalid token, or ACCOUNT_NOT_FOUND',
  })
  @ApiServiceUnavailableResponse({
    type: ApiErrorResponse,
    description:
      'MAIL_DELIVERY_FAILED: the confirmation link could not be sent',
  })
  @ApiInternalServerErrorResponse({
    type: ApiErrorResponse,
    description: 'Unexpected error',
  })
  async requestEmailChange(
    @Body() body: RequestEmailChangeBody,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<void> {
    const result = await new RequestEmailChange(
      this.userPrisma,
      this.passwordPrisma,
      this.profilePrisma,
      this.emailChangePrisma,
      this.passwordCrypto,
      this.secureToken,
      this.mailSender,
    ).execute({
      userId: user.id,
      newEmail: body?.newEmail,
      currentPassword: body?.currentPassword,
      confirmationUrl: this.confirmationUrl,
    });
    if (result.isFailure) {
      throw this.exceptionOf(
        result.errors ?? [],
        REQUEST_EMAIL_CHANGE_CODES,
        'Could not request the e-mail change',
      );
    }
    // The flag means a different recipient on each path, so the log names neither the address nor the path.
    if (!result.instance.noticeDelivered) {
      this.logger.warn(`E-mail change notice not delivered (user ${user.id})`);
    }
  }

  @Put('password')
  @HttpCode(204)
  @ApiOperation({ summary: 'Change the signed-in person password' })
  @ApiNoContentResponse({ description: 'Password changed, empty body' })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description:
      'INVALID_CURRENT_PASSWORD (never 401, which would sign the person out), PASSWORD_UNCHANGED, WEAK_PASSWORD',
  })
  @ApiUnauthorizedResponse({
    type: ApiErrorResponse,
    description: 'Missing or invalid token, or ACCOUNT_NOT_FOUND',
  })
  @ApiInternalServerErrorResponse({
    type: ApiErrorResponse,
    description: 'Unexpected error',
  })
  async changePassword(
    @Body() body: ChangePasswordBody,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<void> {
    const result = await new ChangePassword(
      this.userPrisma,
      this.passwordPrisma,
      this.profilePrisma,
      this.passwordCrypto,
      this.mailSender,
    ).execute({
      userId: user.id,
      currentPassword: body?.currentPassword,
      newPassword: body?.newPassword,
    });
    if (result.isFailure) {
      throw this.exceptionOf(
        result.errors ?? [],
        CHANGE_PASSWORD_CODES,
        'Could not change the password',
      );
    }
    if (!result.instance.noticeDelivered) {
      this.logger.warn(
        `Password change notice not delivered (user ${user.id})`,
      );
    }
  }

  private async readProfile(userId: string): Promise<ProfileResponse> {
    const found = await this.myProfilePrisma.findById(userId);
    if (found.isFailure) {
      throw unexpectedError(
        this.logger,
        'Could not read the profile',
        found.errors ?? [],
      );
    }
    if (!found.instance) {
      throw new UnauthorizedException(UserErrors.ACCOUNT_NOT_FOUND);
    }
    return found.instance;
  }

  private exceptionOf(
    errors: string[],
    known: ReadonlySet<string>,
    context: string,
  ): HttpException {
    if (errors.length === 0 || !errors.every((code) => known.has(code))) {
      return unexpectedError(this.logger, context, errors);
    }
    if (errors.includes(UserErrors.ACCOUNT_NOT_FOUND)) {
      return new UnauthorizedException(UserErrors.ACCOUNT_NOT_FOUND);
    }
    if (errors.includes(RequestEmailChangeErrors.MAIL_DELIVERY_FAILED)) {
      return new ServiceUnavailableException(
        RequestEmailChangeErrors.MAIL_DELIVERY_FAILED,
      );
    }
    return new BadRequestException({ message: errors });
  }
}
