import { Injectable, UnauthorizedException } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';

@Injectable()
export class LocalAuthGuard extends AuthGuard('local') {
  handleRequest<T = AuthenticatedUser>(error: unknown, user: T | false): T {
    if (error instanceof Error) {
      throw error;
    }

    if (!user) {
      throw new UnauthorizedException('Email hoặc mật khẩu không đúng');
    }

    return user;
  }
}
