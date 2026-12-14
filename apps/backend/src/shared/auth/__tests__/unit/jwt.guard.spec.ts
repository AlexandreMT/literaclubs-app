import 'reflect-metadata';
import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { OptionalAuth } from '../../../decorators/optional-auth.decorator';
import { JwtGuard } from '../../jwt.guard';
import { JwtStrategy } from '../../jwt.strategy';

const SECRET = 'a-test-secret-with-at-least-32-characters';

@OptionalAuth()
class OptionalRoutes {}

class ProtectedRoutes {}

const handler = () => undefined;

type FakeRequest = { headers: Record<string, string>; user?: unknown };

function contextFor(controller: Function, request: FakeRequest) {
  return {
    getHandler: () => handler,
    getClass: () => controller,
    getType: () => 'http',
    getArgs: () => [request, {}, () => undefined],
    getArgByIndex: (index: number) => [request, {}, () => undefined][index],
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => ({}),
      getNext: () => () => undefined,
    }),
  } as unknown as ExecutionContext;
}

describe('JwtGuard', () => {
  const guard = new JwtGuard(new Reflector());
  const jwtService = new JwtService({ secret: SECRET });

  beforeAll(() => {
    // Registers the 'jwt' passport strategy the guard delegates to.
    new JwtStrategy({ get: () => SECRET } as unknown as ConfigService);
  });

  const validToken = () =>
    jwtService.sign({ sub: 'user-1', name: 'Ana', email: 'ana@example.com' });

  it('lets an optional-auth route through without an Authorization header, with no user', async () => {
    const request: FakeRequest = { headers: {} };

    await expect(
      guard.canActivate(contextFor(OptionalRoutes, request)),
    ).resolves.toBe(true);
    expect(request.user).toBeUndefined();
  });

  it('attaches the user on an optional-auth route when the token is valid', async () => {
    const request: FakeRequest = {
      headers: { authorization: `Bearer ${validToken()}` },
    };

    await expect(
      guard.canActivate(contextFor(OptionalRoutes, request)),
    ).resolves.toBe(true);
    expect(request.user).toEqual({
      id: 'user-1',
      name: 'Ana',
      email: 'ana@example.com',
    });
  });

  it('lets an optional-auth route through with an invalid token, as anonymous', async () => {
    const request: FakeRequest = {
      headers: { authorization: 'Bearer not-a-real-token' },
    };

    await expect(
      guard.canActivate(contextFor(OptionalRoutes, request)),
    ).resolves.toBe(true);
    expect(request.user).toBeUndefined();
  });

  it('still refuses a protected route without a token', async () => {
    const request: FakeRequest = { headers: {} };

    await expect(
      guard.canActivate(contextFor(ProtectedRoutes, request)),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
