import { Prisma } from '../generated/prisma/client';

export const PAYROLL_SELECT = {
  id: true,
  baseSalary: true,
  bonuses: true,
  deductions: true,
  totalSalary: true,
  payPeriodStart: true,
  payPeriodEnd: true,
  status: true,
  createdAt: true,
  employee: { select: { id: true, firstName: true, lastName: true } },
} satisfies Prisma.PayrollSelect;

export type PayrollView = Prisma.PayrollGetPayload<{
  select: typeof PAYROLL_SELECT;
}>;

export interface ProcessPayrollResult {
  payPeriodStart: string;
  payPeriodEnd: string;
  created: number;
  skippedExisting: number;
  skippedNoSalary: number;
  payrolls: PayrollView[];
}
