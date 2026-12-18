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
  ApiHeader,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiInternalServerErrorResponse,
} from '@nestjs/swagger';
import {
  ChangeAccountLocale,
  ChangeAccountLocaleErrors,
  ChangePassword,
  ChangePasswordErrors,
  RequestEmailChange,
  RequestEmailChangeErrors,
  UpdateProfile,
  UpdateProfileErrors,
  UpdateProfileInput,
  UserErrors,
} from '@literaclubs/account';
import { type AuthenticatedUser, TimeZone } from '@literaclubs/shared';
import { ClientTimeZone, CurrentUser } from '../../../shared/decorators';
import { ApiErrorResponse, unexpectedError } from '../../../shared/errors';
import { InProcessEventBus } from '../../../shared/events';
import { QueuedMailSender } from '../../notification';
import { BcryptPasswordCrypto } from '../provider/bcrypt-password-crypto.provider';
import { CryptoSecureToken } from '../provider/crypto-secure-token.provider';
import { EmailChangePrisma } from '../provider/email-change.prisma';
import { MyProfilePrisma } from '../provider/my-profile.prisma';
import { PasswordPrisma } from '../provider/password.prisma';
import { ProfilePrisma } from '../provider/profile.prisma';
import { UserPrisma } from '../provider/user.prisma';
import {
  ChangeLocaleBody,
  ChangePasswordBody,
  RequestEmailChangeBody,
  UpdateProfileBody,
} from './me-profile.request';
import { ProfileResponse } from './me-profile.response';

// The known codes of each route are the values of its use case's error map.
const knownCodes = (errors: Record<string, string>): Set<string> =>
  new Set(Object.values(errors));
// Every code but the ones that answer another status is a 400 and is documented as such.
const badRequestCodes = (errors: Record<string, string>): string =>
  Object.values(errors)
    .filter(
      (code) =>
        code !== UserErrors.ACCOUNT_NOT_FOUND &&
        code !== RequestEmailChangeErrors.MAIL_DELIVERY_FAILED,
    )
    .join(', ');

const UPDATE_PROFILE_CODES = knownCodes(UpdateProfileErrors);
const REQUEST_EMAIL_CHANGE_CODES = knownCodes(RequestEmailChangeErrors);
const CHANGE_PASSWORD_CODES = knownCodes(ChangePasswordErrors);
const CHANGE_LOCALE_CODES = knownCodes(ChangeAccountLocaleErrors);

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
    private readonly mailSender: QueuedMailSender,
    private readonly eventBus: InProcessEventBus,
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
    description: `Invalid input: ${badRequestCodes(UpdateProfileErrors)}`,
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
    description: `${badRequestCodes(RequestEmailChangeErrors)} (never 401, which would sign the person out)`,
  })
  @ApiUnauthorizedResponse({
    type: ApiErrorResponse,
    description: 'Missing or invalid token, or ACCOUNT_NOT_FOUND',
  })
  @ApiServiceUnavailableResponse({
    type: ApiErrorResponse,
    description:
      'MAIL_DELIVERY_FAILED: the confirmation link could not be queued for sending',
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
      this.eventBus,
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
  }

  @Patch('locale')
  @HttpCode(204)
  @ApiOperation({
    summary:
      'Update the signed-in person preferred interface and e-mail locale',
  })
  @ApiNoContentResponse({ description: 'Locale updated, empty body' })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: badRequestCodes(ChangeAccountLocaleErrors),
  })
  @ApiUnauthorizedResponse({
    type: ApiErrorResponse,
    description: 'Missing or invalid token, or ACCOUNT_NOT_FOUND',
  })
  @ApiInternalServerErrorResponse({
    type: ApiErrorResponse,
    description: 'Unexpected error',
  })
  async changeLocale(
    @Body() body: ChangeLocaleBody,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<void> {
    const result = await new ChangeAccountLocale(this.userPrisma).execute({
      userId: user.id,
      locale: body?.locale,
    });
    if (result.isFailure) {
      throw this.exceptionOf(
        result.errors ?? [],
        CHANGE_LOCALE_CODES,
        'Could not update the account locale',
      );
    }
  }

  @Put('password')
  @HttpCode(204)
  @ApiOperation({ summary: 'Change the signed-in person password' })
  @ApiHeader({
    name: 'X-Time-Zone',
    required: false,
    description:
      'Client IANA time zone used to format the password change notice (defaults to UTC)',
  })
  @ApiNoContentResponse({ description: 'Password changed, empty body' })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: `${badRequestCodes(ChangePasswordErrors)} (INVALID_CURRENT_PASSWORD is never 401, which would sign the person out)`,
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
    @ClientTimeZone() rawTimeZone?: string,
  ): Promise<void> {
    const parsedTimeZone =
      rawTimeZone !== undefined ? TimeZone.tryCreate(rawTimeZone) : undefined;
    const timeZone = parsedTimeZone?.isOk
      ? parsedTimeZone.instance.value
      : undefined;
    const result = await new ChangePassword(
      this.userPrisma,
      this.passwordPrisma,
      this.profilePrisma,
      this.passwordCrypto,
      this.eventBus,
    ).execute({
      userId: user.id,
      currentPassword: body?.currentPassword,
      newPassword: body?.newPassword,
      timeZone,
    });
    if (result.isFailure) {
      throw this.exceptionOf(
        result.errors ?? [],
        CHANGE_PASSWORD_CODES,
        'Could not change the password',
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
