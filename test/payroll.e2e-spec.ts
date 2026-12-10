import type { INestApplication } from '@nestjs/common';
import { Role } from '../src/common/enums/role.enum';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  ApiFailure,
  ApiSuccess,
  Page,
  TestStaff,
  TestUser,
  api,
  bearer,
  bodyOf,
  createTestApp,
  createUser,
  resetDatabase,
  seedStaff,
} from './helpers/test-app';

interface PayrollData {
  id: number;
  baseSalary: string;
  bonuses: string;
  deductions: string;
  totalSalary: string;
  payPeriodStart: string;
  payPeriodEnd: string;
  status: string;
  employee: { id: number; firstName: string; lastName: string };
}

interface ProcessData {
  payPeriodStart: string;
  payPeriodEnd: string;
  created: number;
  skippedExisting: number;
  skippedNoSalary: number;
  payrolls: PayrollData[];
}

interface AuditData {
  id: string;
  actorId: number | null;
  action: string;
  tableName: string;
  recordId: number;
  oldValue: Record<string, unknown> | null;
  newValue: Record<string, unknown> | null;
  ipAddress: string | null;
}

const PERIOD = { payPeriodStart: '2026-12-01', payPeriodEnd: '2026-12-31' };

describe('Payroll và Audit log (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let staff: TestStaff;
  let processed: ProcessData;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    await resetDatabase(prisma);
    staff = await seedStaff(app, prisma);

    await createUser(prisma, {
      email: 'gone@test.local',
      role: Role.USER,
      baseSalary: 5000,
      status: 'TERMINATED',
    });
    await createUser(prisma, { email: 'nosalary@test.local', role: Role.USER });

    await prepareLeaves();
  });

  afterAll(async () => {
    await app.close();
  });

  async function submit(
    user: TestUser,
    startDate: string,
    endDate: string,
  ): Promise<number> {
    const response = await api(app)
      .post('/leave-requests')
      .set('Authorization', bearer(user))
      .send({ startDate, endDate, type: 'VACATION' })
      .expect(201);
    return bodyOf<ApiSuccess<{ id: number }>>(response).data.id;
  }

  async function prepareLeaves(): Promise<void> {
    const approved = await submit(staff.employee, '2026-12-21', '2026-12-23');
    await api(app)
      .patch(`/leave-requests/${approved}/approve-manager`)
      .set('Authorization', bearer(staff.manager))
      .expect(200);
    await api(app)
      .patch(`/leave-requests/${approved}/approve-hr`)
      .set('Authorization', bearer(staff.hr))
      .expect(200);

    await submit(staff.employee, '2026-12-28', '2026-12-29');
    await submit(staff.employee, '2026-12-05', '2026-12-06');

    const rejected = await submit(staff.lonely, '2026-12-07', '2026-12-08');
    await api(app)
      .patch(`/leave-requests/${rejected}/reject`)
      .set('Authorization', bearer(staff.hr))
      .expect(200);
  }

  function process(
    user: TestUser,
    body: object,
  ): ReturnType<ReturnType<typeof api>['post']> {
    return api(app)
      .post('/payrolls/process')
      .set('Authorization', bearer(user))
      .send(body);
  }

  describe('POST /payrolls/process', () => {
    it.each([['employee'], ['manager'], ['admin']] as const)(
      '%s không có quyền chạy tính lương (403)',
      async (key) => {
        await process(staff[key], PERIOD).expect(403);
      },
    );

    it('kỳ lương kết thúc trước ngày bắt đầu trả 400', async () => {
      const response = await process(staff.hr, {
        payPeriodStart: '2026-12-31',
        payPeriodEnd: '2026-12-01',
      }).expect(400);

      expect(bodyOf<ApiFailure>(response).message).toBe(
        'Ngày kết thúc kỳ lương không được trước ngày bắt đầu',
      );
    });

    it('sai định dạng ngày hoặc thiếu trường trả 400', async () => {
      await process(staff.hr, {
        payPeriodStart: '01/12/2026',
        payPeriodEnd: '2026-12-31',
      }).expect(400);
      await process(staff.hr, { payPeriodStart: '2026-12-01' }).expect(400);
    });

    it('HR tạo phiếu cho nhân viên ACTIVE có lương, báo số người bị bỏ qua', async () => {
      const response = await process(staff.hr, PERIOD).expect(201);
      processed = bodyOf<ApiSuccess<ProcessData>>(response).data;

      expect(processed.created).toBe(6);
      expect(processed.skippedExisting).toBe(0);
      expect(processed.skippedNoSalary).toBe(1);

      const owners = processed.payrolls
        .map((payroll) => payroll.employee.id)
        .sort();
      expect(owners).toEqual(
        [
          staff.admin.id,
          staff.hr.id,
          staff.manager.id,
          staff.otherManager.id,
          staff.employee.id,
          staff.lonely.id,
        ].sort(),
      );
      expect(
        processed.payrolls.every((payroll) => payroll.status === 'PENDING'),
      ).toBe(true);
    });

    function payrollOf(user: TestUser): PayrollData {
      const found = processed.payrolls.find(
        (payroll) => payroll.employee.id === user.id,
      );
      if (!found) {
        throw new Error('Không tìm thấy phiếu lương trong kết quả');
      }
      return found;
    }

    it('không nghỉ thì không bị khấu trừ, total_salary = lương cơ bản', () => {
      const payroll = payrollOf(staff.manager);

      expect(Number(payroll.baseSalary)).toBe(3500);
      expect(Number(payroll.bonuses)).toBe(0);
      expect(Number(payroll.deductions)).toBe(0);
      expect(Number(payroll.totalSalary)).toBe(3500);
    });

    it('nghỉ vượt hạn mức + đơn chưa duyệt bị trừ, cuối tuần không tính', () => {
      const payroll = payrollOf(staff.employee);

      expect(Number(payroll.baseSalary)).toBe(2200);
      expect(Number(payroll.deductions)).toBe(300);
      expect(Number(payroll.totalSalary)).toBe(1900);
    });

    it('đơn bị từ chối tính là ngày không hợp lệ, làm tròn 2 chữ số', () => {
      const payroll = payrollOf(staff.lonely);

      expect(payroll.deductions).toBe('181.82');
      expect(payroll.totalSalary).toBe('1818.18');
    });

    it('total_salary do PostgreSQL sinh đúng công thức base + bonuses - deductions', async () => {
      const rows = await prisma.payroll.findMany();

      expect(rows).toHaveLength(6);
      for (const row of rows) {
        const expected = row.baseSalary.plus(row.bonuses).minus(row.deductions);
        expect(row.totalSalary?.equals(expected)).toBe(true);
      }
    });

    it('nhân viên đã nghỉ việc không có phiếu lương', async () => {
      const count = await prisma.payroll.count({
        where: { employee: { email: 'gone@test.local' } },
      });

      expect(count).toBe(0);
    });

    it('chạy lại đúng kỳ hoặc kỳ chồng lấn không tạo phiếu trùng', async () => {
      const again = await process(staff.hr, PERIOD).expect(201);
      const overlap = await process(staff.hr, {
        payPeriodStart: '2026-12-15',
        payPeriodEnd: '2027-01-15',
      }).expect(201);

      for (const response of [again, overlap]) {
        const data = bodyOf<ApiSuccess<ProcessData>>(response).data;
        expect(data.created).toBe(0);
        expect(data.skippedExisting).toBe(6);
      }
      expect(await prisma.payroll.count()).toBe(6);
    });

    it('kỳ lương kế tiếp (không chồng lấn) vẫn tạo được', async () => {
      const response = await process(staff.hr, {
        payPeriodStart: '2027-01-01',
        payPeriodEnd: '2027-01-31',
      }).expect(201);

      expect(bodyOf<ApiSuccess<ProcessData>>(response).data.created).toBe(6);
    });
  });

  describe('xem phiếu lương', () => {
    async function list(
      user: TestUser,
      query = '',
    ): Promise<Page<PayrollData>> {
      const response = await api(app)
        .get(`/payrolls${query}`)
        .set('Authorization', bearer(user))
        .expect(200);
      return bodyOf<ApiSuccess<Page<PayrollData>>>(response).data;
    }

    it.each([['employee'], ['manager']] as const)(
      '%s chỉ thấy phiếu của chính mình',
      async (key) => {
        const page = await list(staff[key]);

        expect(page.meta.total).toBe(2);
        expect(
          page.items.every((item) => item.employee.id === staff[key].id),
        ).toBe(true);
      },
    );

    it('nhân viên truyền employeeId của người khác vẫn chỉ thấy phiếu của mình', async () => {
      const page = await list(
        staff.employee,
        `?employeeId=${staff.manager.id}`,
      );

      expect(
        page.items.every((item) => item.employee.id === staff.employee.id),
      ).toBe(true);
    });

    it.each([['hr'], ['admin']] as const)(
      '%s thấy toàn công ty',
      async (key) => {
        const page = await list(staff[key], '?limit=100');

        expect(page.meta.total).toBe(12);
      },
    );

    it('HR lọc theo employeeId và status', async () => {
      const page = await list(
        staff.hr,
        `?employeeId=${staff.employee.id}&status=PENDING`,
      );

      expect(page.meta.total).toBe(2);
    });

    it('status sai trả 400', async () => {
      await api(app)
        .get('/payrolls?status=XYZ')
        .set('Authorization', bearer(staff.hr))
        .expect(400);
    });

    it('chi tiết: xem phiếu của mình được, của người khác bị 403', async () => {
      const own = processed.payrolls.find(
        (payroll) => payroll.employee.id === staff.employee.id,
      );
      const other = processed.payrolls.find(
        (payroll) => payroll.employee.id === staff.manager.id,
      );

      await api(app)
        .get(`/payrolls/${own?.id}`)
        .set('Authorization', bearer(staff.employee))
        .expect(200);

      const denied = await api(app)
        .get(`/payrolls/${other?.id}`)
        .set('Authorization', bearer(staff.employee))
        .expect(403);
      expect(bodyOf<ApiFailure>(denied).message).toBe(
        'Bạn chỉ được xem phiếu lương của chính mình',
      );
    });

    it('HR và ADMIN xem được phiếu của bất kỳ ai; ID lạ trả 404', async () => {
      const target = processed.payrolls[0].id;

      await api(app)
        .get(`/payrolls/${target}`)
        .set('Authorization', bearer(staff.hr))
        .expect(200);
      await api(app)
        .get(`/payrolls/${target}`)
        .set('Authorization', bearer(staff.admin))
        .expect(200);
      await api(app)
        .get('/payrolls/999999')
        .set('Authorization', bearer(staff.hr))
        .expect(404);
    });
  });

  describe('PATCH /payrolls/:id/pay', () => {
    let payrollId: number;

    beforeAll(() => {
      payrollId = processed.payrolls[0].id;
    });

    it.each([['employee'], ['manager'], ['admin']] as const)(
      '%s không có quyền đánh dấu đã trả (403)',
      async (key) => {
        await api(app)
          .patch(`/payrolls/${payrollId}/pay`)
          .set('Authorization', bearer(staff[key]))
          .expect(403);
      },
    );

    it('HR đánh dấu PAID, lần hai trả 409, ID lạ trả 404', async () => {
      const response = await api(app)
        .patch(`/payrolls/${payrollId}/pay`)
        .set('Authorization', bearer(staff.hr))
        .expect(200);
      expect(bodyOf<ApiSuccess<PayrollData>>(response).data.status).toBe(
        'PAID',
      );

      await api(app)
        .patch(`/payrolls/${payrollId}/pay`)
        .set('Authorization', bearer(staff.hr))
        .expect(409);
      await api(app)
        .patch('/payrolls/999999/pay')
        .set('Authorization', bearer(staff.hr))
        .expect(404);
    });
  });

  describe('GET /audit-logs', () => {
    async function logs(query: string): Promise<Page<AuditData>> {
      const response = await api(app)
        .get(`/audit-logs${query}`)
        .set('Authorization', bearer(staff.admin))
        .expect(200);
      return bodyOf<ApiSuccess<Page<AuditData>>>(response).data;
    }

    it.each([['employee'], ['manager'], ['hr']] as const)(
      '%s không xem được audit log (403)',
      async (key) => {
        await api(app)
          .get('/audit-logs')
          .set('Authorization', bearer(staff[key]))
          .expect(403);
      },
    );

    it('trigger ghi INSERT cho mỗi phiếu lương với actor là người chạy tính lương', async () => {
      const page = await logs('?tableName=payrolls&action=INSERT&limit=100');

      expect(page.meta.total).toBe(12);
      expect(page.items.every((item) => item.actorId === staff.hr.id)).toBe(
        true,
      );
      expect(page.items.every((item) => item.oldValue === null)).toBe(true);
      expect(page.items[0].newValue).toMatchObject({ status: 'PENDING' });
    });

    it('trigger ghi UPDATE khi đánh dấu PAID: giá trị cũ, mới, IP, id dạng chuỗi', async () => {
      const page = await logs('?tableName=payrolls&action=UPDATE');

      expect(page.meta.total).toBe(1);
      const [entry] = page.items;
      expect(typeof entry.id).toBe('string');
      expect(entry.actorId).toBe(staff.hr.id);
      expect(entry.recordId).toBe(processed.payrolls[0].id);
      expect(entry.oldValue).toMatchObject({ status: 'PENDING' });
      expect(entry.newValue).toMatchObject({ status: 'PAID' });
      expect(entry.ipAddress).toBeTruthy();
    });

    it('sửa lương nhân viên qua API được ghi lại, không lộ mật khẩu', async () => {
      await api(app)
        .patch(`/employees/${staff.lonely.id}`)
        .set('Authorization', bearer(staff.hr))
        .send({ baseSalary: 2500, password: 'MatKhauMoi@123' })
        .expect(200);

      const page = await logs(
        `?tableName=employees&action=UPDATE&recordId=${staff.lonely.id}&actorId=${staff.hr.id}`,
      );

      expect(page.meta.total).toBe(1);
      expect(Number(page.items[0].oldValue?.base_salary)).toBe(2000);
      expect(Number(page.items[0].newValue?.base_salary)).toBe(2500);
      expect(JSON.stringify(page.items)).not.toContain('password');
    });

    it('lọc sai trả 400; sắp xếp mới nhất trước', async () => {
      await api(app)
        .get('/audit-logs?tableName=leave_requests')
        .set('Authorization', bearer(staff.admin))
        .expect(400);

      const page = await logs('?limit=100');
      const ids = page.items.map((item) => BigInt(item.id));
      const sorted = [...ids].sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));
      expect(ids).toEqual(sorted);
    });
  });
});
