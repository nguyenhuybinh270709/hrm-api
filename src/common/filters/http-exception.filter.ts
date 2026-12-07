import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import { Prisma } from '../../generated/prisma/client';
import { ApiErrorResponse } from '../interfaces/api-response.interface';

interface NormalizedError {
  statusCode: number;
  message: string;
  error: string;
  errors?: string[];
}

const STATUS_NAMES: Record<number, string> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  409: 'Conflict',
  500: 'Internal Server Error',
};

const VALIDATION_MESSAGE = 'Dữ liệu gửi lên không hợp lệ';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const normalized = this.normalize(exception);

    if (normalized.statusCode >= 500) {
      this.logger.error(
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    const body: ApiErrorResponse = {
      success: false,
      ...normalized,
      timestamp: new Date().toISOString(),
    };

    response.status(normalized.statusCode).json(body);
  }

  private normalize(exception: unknown): NormalizedError {
    if (exception instanceof HttpException) {
      return this.fromHttpException(exception);
    }

    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      return this.fromPrismaError(exception);
    }

    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'Lỗi hệ thống, vui lòng thử lại sau',
      error: STATUS_NAMES[500],
    };
  }

  private fromHttpException(exception: HttpException): NormalizedError {
    const statusCode = exception.getStatus();
    const payload = exception.getResponse();
    const error = STATUS_NAMES[statusCode] ?? exception.name;

    if (typeof payload === 'string') {
      return { statusCode, message: payload, error };
    }

    if (isRecord(payload) && Array.isArray(payload.message)) {
      const errors = payload.message.filter(
        (item): item is string => typeof item === 'string',
      );
      return { statusCode, message: VALIDATION_MESSAGE, error, errors };
    }

    if (isRecord(payload) && typeof payload.message === 'string') {
      return { statusCode, message: payload.message, error };
    }

    return { statusCode, message: exception.message, error };
  }

  private fromPrismaError(
    exception: Prisma.PrismaClientKnownRequestError,
  ): NormalizedError {
    switch (exception.code) {
      case 'P2002':
        return {
          statusCode: HttpStatus.CONFLICT,
          message: 'Dữ liệu đã tồn tại, vui lòng kiểm tra các trường trùng lặp',
          error: STATUS_NAMES[409],
        };
      case 'P2003':
        return {
          statusCode: HttpStatus.BAD_REQUEST,
          message: 'Dữ liệu tham chiếu không tồn tại hoặc đang được sử dụng',
          error: STATUS_NAMES[400],
        };
      case 'P2025':
        return {
          statusCode: HttpStatus.NOT_FOUND,
          message: 'Không tìm thấy bản ghi được yêu cầu',
          error: STATUS_NAMES[404],
        };
      default:
        return {
          statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
          message: 'Lỗi cơ sở dữ liệu, vui lòng thử lại sau',
          error: STATUS_NAMES[500],
        };
    }
  }
}
