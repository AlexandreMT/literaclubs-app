import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { ValidationError } from '@literaclubs/shared';
import { ApiErrorResponse } from './api-error.response';

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const body = this._buildBody(exception, request.url);
    response.status(body.statusCode).json(body);
  }

  private _buildBody(exception: unknown, path: string): ApiErrorResponse {
    const timestamp = new Date().toISOString();

    if (exception instanceof ValidationError) {
      return {
        statusCode: exception.status ?? HttpStatus.BAD_REQUEST,
        error: 'Validation Error',
        message: [exception.codes],
        details: exception.messages,
        path,
        timestamp,
      };
    }

    if (exception instanceof HttpException) {
      const payload = exception.getResponse();
      const details = this._detailsOf(payload);
      return {
        statusCode: exception.getStatus(),
        error: exception.name,
        message: this._messagesOf(payload, exception.message),
        ...(details && { details }),
        path,
        timestamp,
      };
    }

    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      error: 'Internal Error',
      message: ['An unexpected error occurred. Please try again later.'],
      path,
      timestamp,
    };
  }

  // An HttpException's response is its message, or an object whose `message` is one message or a
  // list of them (ValidationPipe sends a list); anything else falls back to the exception's message.
  private _messagesOf(payload: string | object, fallback: string): string[] {
    const raw =
      typeof payload === 'string'
        ? payload
        : 'message' in payload
          ? payload.message
          : undefined;
    if (Array.isArray(raw)) return raw.map(String);
    return [typeof raw === 'string' ? raw : fallback];
  }

  // The parameters of the error code travel in the response object's `details` list; absent or
  // not a list, the key stays out of the body.
  private _detailsOf(payload: string | object): unknown[] | undefined {
    if (typeof payload === 'string' || !('details' in payload))
      return undefined;
    return Array.isArray(payload.details) ? payload.details : undefined;
  }
}
