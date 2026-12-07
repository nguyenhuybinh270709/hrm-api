import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { Observable, tap } from 'rxjs';

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('Handler');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const target = `${context.getClass().name}.${context.getHandler().name}`;
    const startedAt = Date.now();

    return next
      .handle()
      .pipe(
        tap(() =>
          this.logger.debug(`${target} chạy trong ${Date.now() - startedAt}ms`),
        ),
      );
  }
}
