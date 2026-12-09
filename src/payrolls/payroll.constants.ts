export const PayrollStatus = {
  PENDING: 'PENDING',
  PAID: 'PAID',
} as const;

export type PayrollStatus = (typeof PayrollStatus)[keyof typeof PayrollStatus];

export const STANDARD_WORKING_DAYS = 22;

export const PAID_LEAVE_DAYS_PER_PERIOD = 2;
