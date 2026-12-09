import { Prisma } from '../generated/prisma/client';
import { LeaveStatus } from '../leave-requests/leave.constants';
import {
  calculateDeduction,
  countInvalidLeaveDays,
  LeaveSpan,
} from './payroll-calculator';

function d(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

function leave(start: string, end: string, status: string): LeaveSpan {
  return { startDate: d(start), endDate: d(end), status };
}

const periodStart = d('2026-12-01');
const periodEnd = d('2026-12-31');

describe('countInvalidLeaveDays', () => {
  it('không có đơn nghỉ thì không có ngày không hợp lệ', () => {
    expect(countInvalidLeaveDays([], periodStart, periodEnd)).toBe(0);
  });

  it('nghỉ được duyệt cuối trong hạn mức thì không bị trừ', () => {
    const leaves = [
      leave('2026-12-07', '2026-12-08', LeaveStatus.APPROVED_BY_HR),
    ];
    expect(countInvalidLeaveDays(leaves, periodStart, periodEnd)).toBe(0);
  });

  it('nghỉ được duyệt cuối vượt hạn mức thì chỉ trừ phần vượt', () => {
    const leaves = [
      leave('2026-12-07', '2026-12-11', LeaveStatus.APPROVED_BY_HR),
    ];
    expect(countInvalidLeaveDays(leaves, periodStart, periodEnd)).toBe(3);
  });

  it.each([
    LeaveStatus.PENDING,
    LeaveStatus.APPROVED_BY_MANAGER,
    LeaveStatus.REJECTED,
  ])('đơn ở trạng thái %s bị tính là ngày không hợp lệ', (status) => {
    const leaves = [leave('2026-12-07', '2026-12-09', status)];
    expect(countInvalidLeaveDays(leaves, periodStart, periodEnd)).toBe(3);
  });

  it('không trừ lặp khi đơn bị từ chối trùng ngày với đơn đã duyệt', () => {
    const leaves = [
      leave('2026-12-07', '2026-12-08', LeaveStatus.REJECTED),
      leave('2026-12-07', '2026-12-08', LeaveStatus.APPROVED_BY_HR),
    ];
    expect(countInvalidLeaveDays(leaves, periodStart, periodEnd)).toBe(0);
  });

  it('không tính cuối tuần', () => {
    const leaves = [leave('2026-12-05', '2026-12-06', LeaveStatus.PENDING)];
    expect(countInvalidLeaveDays(leaves, periodStart, periodEnd)).toBe(0);
  });

  it('chỉ tính phần nằm trong kỳ lương', () => {
    const leaves = [leave('2026-11-26', '2026-12-02', LeaveStatus.PENDING)];
    expect(countInvalidLeaveDays(leaves, periodStart, periodEnd)).toBe(2);
  });

  it('cộng dồn ngày không hợp lệ và phần vượt hạn mức', () => {
    const leaves = [
      leave('2026-12-07', '2026-12-09', LeaveStatus.APPROVED_BY_HR),
      leave('2026-12-14', '2026-12-15', LeaveStatus.PENDING),
    ];
    expect(countInvalidLeaveDays(leaves, periodStart, periodEnd)).toBe(3);
  });
});

describe('calculateDeduction', () => {
  it('bằng 0 khi không có ngày không hợp lệ', () => {
    const result = calculateDeduction(new Prisma.Decimal(2200), 0);
    expect(result.toString()).toBe('0');
  });

  it('lương ngày = lương cơ bản / 22', () => {
    const result = calculateDeduction(new Prisma.Decimal(2200), 3);
    expect(result.toString()).toBe('300');
  });

  it('làm tròn 2 chữ số thập phân', () => {
    const result = calculateDeduction(new Prisma.Decimal(2000), 1);
    expect(result.toString()).toBe('90.91');
  });

  it('không vượt quá lương cơ bản', () => {
    const result = calculateDeduction(new Prisma.Decimal(2000), 40);
    expect(result.toString()).toBe('2000');
  });
});
