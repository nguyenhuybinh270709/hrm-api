export const LeaveStatus = {
  PENDING: 'PENDING',
  APPROVED_BY_MANAGER: 'APPROVED_BY_MANAGER',
  APPROVED_BY_HR: 'APPROVED_BY_HR',
  REJECTED: 'REJECTED',
} as const;

export type LeaveStatus = (typeof LeaveStatus)[keyof typeof LeaveStatus];

export const LeaveType = {
  SICK: 'SICK',
  CASUAL: 'CASUAL',
  VACATION: 'VACATION',
} as const;

export type LeaveType = (typeof LeaveType)[keyof typeof LeaveType];
