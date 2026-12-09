import { collectWorkingDays } from './working-days.util';

function d(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

describe('collectWorkingDays', () => {
  it('đếm đủ 5 ngày làm việc trong một tuần thứ Hai đến thứ Sáu', () => {
    const days = collectWorkingDays(
      d('2026-12-07'),
      d('2026-12-11'),
      d('2026-12-01'),
      d('2026-12-31'),
    );
    expect(days.size).toBe(5);
  });

  it('bỏ qua thứ Bảy và Chủ nhật', () => {
    const days = collectWorkingDays(
      d('2026-12-05'),
      d('2026-12-06'),
      d('2026-12-01'),
      d('2026-12-31'),
    );
    expect(days.size).toBe(0);
  });

  it('chỉ lấy phần giao với kỳ lương (cắt ở đầu kỳ)', () => {
    const days = collectWorkingDays(
      d('2026-11-30'),
      d('2026-12-02'),
      d('2026-12-01'),
      d('2026-12-31'),
    );
    expect(days.size).toBe(2);
  });

  it('chỉ lấy phần giao với kỳ lương (cắt ở cuối kỳ)', () => {
    const days = collectWorkingDays(
      d('2026-12-30'),
      d('2027-01-05'),
      d('2026-12-01'),
      d('2026-12-31'),
    );
    expect(days.size).toBe(2);
  });

  it('trả về rỗng khi không giao nhau', () => {
    const days = collectWorkingDays(
      d('2027-02-01'),
      d('2027-02-03'),
      d('2026-12-01'),
      d('2026-12-31'),
    );
    expect(days.size).toBe(0);
  });

  it('đơn một ngày làm việc tính là 1', () => {
    const days = collectWorkingDays(
      d('2026-12-08'),
      d('2026-12-08'),
      d('2026-12-01'),
      d('2026-12-31'),
    );
    expect(days.size).toBe(1);
  });
});
