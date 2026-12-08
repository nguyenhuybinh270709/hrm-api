import { Role } from '../enums/role.enum';

export interface ActorContext {
  userId: number;
  role: Role;
  ip: string | null;
}
