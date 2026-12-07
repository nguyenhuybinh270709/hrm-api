export enum Role {
  USER = 'USER',
  MANAGER = 'MANAGER',
  HR_MANAGER = 'HR_MANAGER',
  ADMIN = 'ADMIN',
}

export function isRole(value: string): value is Role {
  return (Object.values(Role) as string[]).includes(value);
}
