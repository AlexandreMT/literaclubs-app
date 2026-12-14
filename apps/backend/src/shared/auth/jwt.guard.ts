import { ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { OPTIONAL_AUTH_ROUTE } from '../decorators/optional-auth.decorator';
import { PUBLIC_ROUTE } from '../decorators/public.decorator';

@Injectable()
export class JwtGuard extends AuthGuard('jwt') {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  canActivate(context: ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean>(PUBLIC_ROUTE, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    return super.canActivate(context);
  }

  /** On an optional-auth route a missing or invalid token means anonymous, never 401. */
  handleRequest<TUser = unknown>(
    err: unknown,
    user: TUser,
    info: unknown,
    context: ExecutionContext,
    status?: unknown,
  ): TUser {
    const isOptional = this.reflector.getAllAndOverride<boolean>(
      OPTIONAL_AUTH_ROUTE,
      [context.getHandler(), context.getClass()],
    );

    if (isOptional) {
      return (user || undefined) as TUser;
    }

    return super.handleRequest(err, user, info, context, status as never);
  }
}
