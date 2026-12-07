import { Role } from '../enums/role.enum';

export interface AuthenticatedUser {
  id: number;
  email: string;
  role: Role;
}

export interface JwtPayload extends AuthenticatedUser {
  iat?: number;
  exp?: number;
}
