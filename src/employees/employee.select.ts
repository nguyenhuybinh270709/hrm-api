import { Prisma } from '../generated/prisma/client';

export const EMPLOYEE_SELECT = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  role: true,
  status: true,
  baseSalary: true,
  createdAt: true,
  department: { select: { id: true, name: true } },
  jobTitle: { select: { id: true, title: true } },
  manager: { select: { id: true, firstName: true, lastName: true } },
} satisfies Prisma.EmployeeSelect;

export type EmployeeView = Prisma.EmployeeGetPayload<{
  select: typeof EMPLOYEE_SELECT;
}>;
