import { Prisma } from '../generated/prisma/client';
import { LeaveStatus } from '../leave-requests/leave.constants';
import {
  PAID_LEAVE_DAYS_PER_PERIOD,
  STANDARD_WORKING_DAYS,
} from './payroll.constants';
import { collectWorkingDays } from './working-days.util';

export interface LeaveSpan {
  startDate: Date;
  endDate: Date;
  status: string;
}

export function countInvalidLeaveDays(
  leaves: LeaveSpan[],
  periodStart: Date,
  periodEnd: Date,
): number {
  const approvedDays = new Set<number>();
  const unapprovedDays = new Set<number>();

  for (const leave of leaves) {
    const days = collectWorkingDays(
      leave.startDate,
      leave.endDate,
      periodStart,
      periodEnd,
    );
    const target =
      leave.status === String(LeaveStatus.APPROVED_BY_HR)
        ? approvedDays
        : unapprovedDays;
    days.forEach((day) => target.add(day));
  }

  const unapprovedOnly = [...unapprovedDays].filter(
    (day) => !approvedDays.has(day),
  ).length;
  const excessApproved = Math.max(
    0,
    approvedDays.size - PAID_LEAVE_DAYS_PER_PERIOD,
  );

  return unapprovedOnly + excessApproved;
}

export function calculateDeduction(
  baseSalary: Prisma.Decimal,
  invalidDays: number,
): Prisma.Decimal {
  const raw = baseSalary.div(STANDARD_WORKING_DAYS).mul(invalidDays);
  const capped = raw.greaterThan(baseSalary) ? baseSalary : raw;
  return capped.toDecimalPlaces(2);
}
