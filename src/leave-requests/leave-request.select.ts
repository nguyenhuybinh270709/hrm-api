import { Prisma } from '../generated/prisma/client';

const PERSON_SELECT = { id: true, firstName: true, lastName: true } as const;

export const LEAVE_REQUEST_SELECT = {
  id: true,
  startDate: true,
  endDate: true,
  type: true,
  status: true,
  reason: true,
  employee: { select: PERSON_SELECT },
  approvedByManager: { select: PERSON_SELECT },
  approvedByHr: { select: PERSON_SELECT },
} satisfies Prisma.LeaveRequestSelect;

export type LeaveRequestView = Prisma.LeaveRequestGetPayload<{
  select: typeof LEAVE_REQUEST_SELECT;
}>;
