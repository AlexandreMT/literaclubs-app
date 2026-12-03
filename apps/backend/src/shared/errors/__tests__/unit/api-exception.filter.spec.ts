import {
  ArgumentsHost,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { ApiErrorResponse } from '../../api-error.response';
import { ApiExceptionFilter } from '../../api-exception.filter';

function run(exception: unknown): ApiErrorResponse {
  let captured: ApiErrorResponse | undefined;
  const response = {
    status: () => response,
    json: (body: ApiErrorResponse) => {
      captured = body;
    },
  };
  const host = {
    switchToHttp: () => ({
      getResponse: () => response,
      getRequest: () => ({ url: '/test' }),
    }),
  } as unknown as ArgumentsHost;

  new ApiExceptionFilter().catch(exception, host);
  if (!captured) throw new Error('the filter did not answer');
  return captured;
}

describe('ApiExceptionFilter', () => {
  test('forwards details from the exception body', () => {
    const body = run(
      new ForbiddenException({
        message: ['FORBIDDEN'],
        details: [{ permission: 'roles.manage' }],
      }),
    );
    expect(body).toMatchObject({
      statusCode: 403,
      message: ['FORBIDDEN'],
      details: [{ permission: 'roles.manage' }],
    });
  });

  test('leaves details out when the exception has none', () => {
    expect(run(new BadRequestException(['A', 'B']))).not.toHaveProperty(
      'details',
    );
    expect(run(new BadRequestException(['A', 'B'])).message).toEqual([
      'A',
      'B',
    ]);
  });
});
