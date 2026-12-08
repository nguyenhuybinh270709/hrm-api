import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { ActorContext } from '../interfaces/actor-context.interface';
import { AuthenticatedRequest } from '../interfaces/authenticated-request.interface';

export const Actor = createParamDecorator(
  (_data: unknown, context: ExecutionContext): ActorContext => {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    return {
      userId: request.user.id,
      role: request.user.role,
      ip: request.ip ?? null,
    };
  },
);
