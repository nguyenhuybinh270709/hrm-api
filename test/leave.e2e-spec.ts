import type { INestApplication } from '@nestjs/common';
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
  resetDatabase,
  seedStaff,
} from './helpers/test-app';

interface Person {
  id: number;
  firstName: string;
  lastName: string;
}

interface LeaveData {
  id: number;
  startDate: string;
  endDate: string;
  type: string;
  status: string;
  reason: string | null;
  employee: Person;
  approvedByManager: Person | null;
  approvedByHr: Person | null;
}

interface LeaveInput {
  startDate: string;
  endDate: string;
  type?: string;
  reason?: string;
}

describe('Leave requests (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let staff: TestStaff;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    await resetDatabase(prisma);
    staff = await seedStaff(app, prisma);
  });

  afterAll(async () => {
    await app.close();
  });

  async function submit(user: TestUser, input: LeaveInput): Promise<LeaveData> {
    const response = await api(app)
      .post('/leave-requests')
      .set('Authorization', bearer(user))
      .send({ type: 'VACATION', ...input })
      .expect(201);
    return bodyOf<ApiSuccess<LeaveData>>(response).data;
  }

  function act(
    user: TestUser,
    id: number,
    action: 'approve-manager' | 'approve-hr' | 'reject',
  ): ReturnType<ReturnType<typeof api>['patch']> {
    return api(app)
      .patch(`/leave-requests/${id}/${action}`)
      .set('Authorization', bearer(user));
  }

  describe('POST /leave-requests', () => {
    it('nhân viên nộp đơn: trạng thái PENDING, gắn đúng người nộp', async () => {
      const leave = await submit(staff.employee, {
        startDate: '2027-01-04',
        endDate: '2027-01-06',
        reason: 'Nghỉ phép năm',
      });

      expect(leave.status).toBe('PENDING');
      expect(leave.employee.id).toBe(staff.employee.id);
      expect(leave.approvedByManager).toBeNull();
      expect(leave.approvedByHr).toBeNull();
      expect(leave.startDate).toBe('2027-01-04T00:00:00.000Z');
    });

    it('ngày kết thúc trước ngày bắt đầu trả 400', async () => {
      const response = await api(app)
        .post('/leave-requests')
        .set('Authorization', bearer(staff.employee))
        .send({ startDate: '2027-02-10', endDate: '2027-02-08', type: 'SICK' })
        .expect(400);

      expect(bodyOf<ApiFailure>(response).message).toBe(
        'Ngày kết thúc không được trước ngày bắt đầu',
      );
    });

    it.each([
      [
        'ngày không tồn tại',
        { startDate: '2027-02-30', endDate: '2027-03-01', type: 'SICK' },
      ],
      [
        'sai định dạng ngày',
        { startDate: '01/02/2027', endDate: '2027-02-03', type: 'SICK' },
      ],
      [
        'loại nghỉ không hợp lệ',
        { startDate: '2027-02-01', endDate: '2027-02-02', type: 'HOLIDAY' },
      ],
      ['thiếu type', { startDate: '2027-02-01', endDate: '2027-02-02' }],
    ])('dữ liệu sai (%s) trả 400', async (_name, payload) => {
      await api(app)
        .post('/leave-requests')
        .set('Authorization', bearer(staff.employee))
        .send(payload)
        .expect(400);
    });

    it('không cho gửi kèm employeeId/status để gian lận', async () => {
      const response = await api(app)
        .post('/leave-requests')
        .set('Authorization', bearer(staff.employee))
        .send({
          startDate: '2027-02-01',
          endDate: '2027-02-02',
          type: 'SICK',
          employeeId: staff.admin.id,
          status: 'APPROVED_BY_HR',
        })
        .expect(400);

      expect(bodyOf<ApiFailure>(response).errors).toEqual(
        expect.arrayContaining([
          'property employeeId should not exist',
          'property status should not exist',
        ]),
      );
    });

    it('khoảng ngày trùng đơn chưa bị từ chối trả 409, ngày liền kề thì được', async () => {
      const overlap = await api(app)
        .post('/leave-requests')
        .set('Authorization', bearer(staff.employee))
        .send({ startDate: '2027-01-06', endDate: '2027-01-08', type: 'SICK' })
        .expect(409);

      expect(bodyOf<ApiFailure>(overlap).message).toBe(
        'Khoảng ngày nghỉ bị trùng với một đơn nghỉ phép khác của bạn',
      );

      await submit(staff.employee, {
        startDate: '2027-01-07',
        endDate: '2027-01-07',
      });
    });

    it('không có token trả 401', async () => {
      await api(app)
        .post('/leave-requests')
        .send({ startDate: '2027-02-01', endDate: '2027-02-02', type: 'SICK' })
        .expect(401);
    });
  });

  describe('GET /leave-requests (phạm vi nhìn thấy)', () => {
    async function list(user: TestUser, query = ''): Promise<Page<LeaveData>> {
      const response = await api(app)
        .get(`/leave-requests${query}`)
        .set('Authorization', bearer(user))
        .expect(200);
      return bodyOf<ApiSuccess<Page<LeaveData>>>(response).data;
    }

    beforeAll(async () => {
      await submit(staff.manager, {
        startDate: '2027-03-01',
        endDate: '2027-03-02',
      });
      await submit(staff.lonely, {
        startDate: '2027-03-03',
        endDate: '2027-03-04',
      });
    });

    it('USER chỉ thấy đơn của chính mình', async () => {
      const page = await list(staff.employee);

      expect(page.items.length).toBeGreaterThan(0);
      expect(
        page.items.every((item) => item.employee.id === staff.employee.id),
      ).toBe(true);
    });

    it('MANAGER thấy đơn của mình và của cấp dưới trực tiếp, không thấy người khác', async () => {
      const page = await list(staff.manager);
      const owners = new Set(page.items.map((item) => item.employee.id));

      expect(owners).toEqual(new Set([staff.manager.id, staff.employee.id]));
    });

    it('MANAGER không có cấp dưới chỉ thấy đơn của mình (không có)', async () => {
      const page = await list(staff.otherManager);

      expect(page.meta.total).toBe(0);
    });

    it.each([['hr'], ['admin']] as const)(
      '%s thấy toàn bộ đơn',
      async (key) => {
        const page = await list(staff[key], '?limit=100');
        const owners = new Set(page.items.map((item) => item.employee.id));

        expect(owners).toEqual(
          new Set([staff.employee.id, staff.manager.id, staff.lonely.id]),
        );
      },
    );

    it('lọc theo trạng thái và phân trang', async () => {
      const page = await list(staff.hr, '?status=PENDING&page=1&limit=2');

      expect(page.items).toHaveLength(2);
      expect(page.meta.limit).toBe(2);
      expect(page.meta.total).toBeGreaterThanOrEqual(4);
      expect(page.meta.totalPages).toBe(Math.ceil(page.meta.total / 2));
      expect(page.items.every((item) => item.status === 'PENDING')).toBe(true);
    });

    it('status hoặc limit sai trả 400', async () => {
      await api(app)
        .get('/leave-requests?status=XYZ')
        .set('Authorization', bearer(staff.hr))
        .expect(400);
      await api(app)
        .get('/leave-requests?limit=1000')
        .set('Authorization', bearer(staff.hr))
        .expect(400);
    });
  });

  describe('luồng duyệt 2 cấp', () => {
    let leave: LeaveData;

    beforeAll(async () => {
      leave = await submit(staff.employee, {
        startDate: '2027-04-05',
        endDate: '2027-04-07',
      });
    });

    it('HR duyệt cấp 2 khi chưa qua quản lý bị chặn (409)', async () => {
      const response = await act(staff.hr, leave.id, 'approve-hr').expect(409);

      expect(bodyOf<ApiFailure>(response).message).toBe(
        'Đơn cần được quản lý trực tiếp duyệt trước khi HR duyệt',
      );
    });

    it.each([['employee'], ['hr'], ['admin']] as const)(
      '%s không có quyền duyệt cấp 1 (403)',
      async (key) => {
        await act(staff[key], leave.id, 'approve-manager').expect(403);
      },
    );

    it('quản lý không phải trực tiếp không được duyệt (403)', async () => {
      const response = await act(
        staff.otherManager,
        leave.id,
        'approve-manager',
      ).expect(403);

      expect(bodyOf<ApiFailure>(response).message).toBe(
        'Bạn không phải quản lý trực tiếp của nhân viên này',
      );
    });

    it('ID không tồn tại trả 404, ID không phải số trả 400', async () => {
      await act(staff.manager, 999999, 'approve-manager').expect(404);
      await api(app)
        .patch('/leave-requests/abc/approve-manager')
        .set('Authorization', bearer(staff.manager))
        .expect(400);
    });

    it('quản lý trực tiếp duyệt cấp 1: APPROVED_BY_MANAGER và ghi người duyệt', async () => {
      const response = await act(
        staff.manager,
        leave.id,
        'approve-manager',
      ).expect(200);
      const data = bodyOf<ApiSuccess<LeaveData>>(response).data;

      expect(data.status).toBe('APPROVED_BY_MANAGER');
      expect(data.approvedByManager?.id).toBe(staff.manager.id);
      expect(data.approvedByHr).toBeNull();
    });

    it('duyệt cấp 1 lần nữa trả 409', async () => {
      await act(staff.manager, leave.id, 'approve-manager').expect(409);
    });

    it.each([['manager'], ['admin'], ['employee']] as const)(
      '%s không có quyền duyệt cấp 2 (403)',
      async (key) => {
        await act(staff[key], leave.id, 'approve-hr').expect(403);
      },
    );

    it('HR duyệt cấp 2: APPROVED_BY_HR, đơn chính thức có hiệu lực', async () => {
      const response = await act(staff.hr, leave.id, 'approve-hr').expect(200);
      const data = bodyOf<ApiSuccess<LeaveData>>(response).data;

      expect(data.status).toBe('APPROVED_BY_HR');
      expect(data.approvedByManager?.id).toBe(staff.manager.id);
      expect(data.approvedByHr?.id).toBe(staff.hr.id);
    });

    it('đơn đã duyệt cuối không thể duyệt hay từ chối nữa (409)', async () => {
      await act(staff.hr, leave.id, 'approve-hr').expect(409);
      await act(staff.hr, leave.id, 'reject').expect(409);
      await act(staff.manager, leave.id, 'reject').expect(409);
    });
  });

  describe('từ chối đơn', () => {
    it('USER và quản lý không liên quan không từ chối được (403)', async () => {
      const leave = await submit(staff.employee, {
        startDate: '2027-05-03',
        endDate: '2027-05-04',
      });

      await act(staff.employee, leave.id, 'reject').expect(403);
      await act(staff.otherManager, leave.id, 'reject').expect(403);
      await act(staff.admin, leave.id, 'reject').expect(403);
    });

    it('quản lý trực tiếp từ chối đơn PENDING, sau đó nộp lại đúng ngày đó được', async () => {
      const leave = await submit(staff.employee, {
        startDate: '2027-05-10',
        endDate: '2027-05-11',
      });

      const response = await act(staff.manager, leave.id, 'reject').expect(200);
      expect(bodyOf<ApiSuccess<LeaveData>>(response).data.status).toBe(
        'REJECTED',
      );

      await submit(staff.employee, {
        startDate: '2027-05-10',
        endDate: '2027-05-11',
      });
    });

    it('HR chỉ từ chối được đơn đã qua cấp 1 (nhân viên còn quản lý)', async () => {
      const leave = await submit(staff.employee, {
        startDate: '2027-05-17',
        endDate: '2027-05-18',
      });

      await act(staff.hr, leave.id, 'reject').expect(409);
      await act(staff.manager, leave.id, 'approve-manager').expect(200);

      const response = await act(staff.hr, leave.id, 'reject').expect(200);
      expect(bodyOf<ApiSuccess<LeaveData>>(response).data.status).toBe(
        'REJECTED',
      );
    });

    it('quản lý không từ chối được đơn đã qua cấp 1 (409)', async () => {
      const leave = await submit(staff.employee, {
        startDate: '2027-05-24',
        endDate: '2027-05-25',
      });
      await act(staff.manager, leave.id, 'approve-manager').expect(200);

      await act(staff.manager, leave.id, 'reject').expect(409);
    });
  });

  describe('nhân viên không có quản lý và tự duyệt', () => {
    it('HR duyệt thẳng đơn PENDING của nhân viên không có quản lý, bỏ qua cấp 1', async () => {
      const leave = await submit(staff.lonely, {
        startDate: '2027-06-07',
        endDate: '2027-06-08',
      });

      await act(staff.manager, leave.id, 'approve-manager').expect(403);

      const response = await act(staff.hr, leave.id, 'approve-hr').expect(200);
      const data = bodyOf<ApiSuccess<LeaveData>>(response).data;

      expect(data.status).toBe('APPROVED_BY_HR');
      expect(data.approvedByManager).toBeNull();
      expect(data.approvedByHr?.id).toBe(staff.hr.id);
    });

    it('HR có thể từ chối thẳng đơn PENDING của nhân viên không có quản lý', async () => {
      const leave = await submit(staff.lonely, {
        startDate: '2027-06-14',
        endDate: '2027-06-15',
      });

      const response = await act(staff.hr, leave.id, 'reject').expect(200);

      expect(bodyOf<ApiSuccess<LeaveData>>(response).data.status).toBe(
        'REJECTED',
      );
    });

    it('HR không tự duyệt hay tự từ chối đơn của chính mình (403)', async () => {
      const leave = await submit(staff.hr, {
        startDate: '2027-06-21',
        endDate: '2027-06-22',
      });

      const approve = await act(staff.hr, leave.id, 'approve-hr').expect(403);
      await act(staff.hr, leave.id, 'reject').expect(403);

      expect(bodyOf<ApiFailure>(approve).message).toBe(
        'Bạn không thể tự duyệt đơn nghỉ phép của chính mình',
      );
    });

    it('quản lý không tự duyệt đơn của chính mình (403)', async () => {
      const leave = await submit(staff.manager, {
        startDate: '2027-06-28',
        endDate: '2027-06-29',
      });

      await act(staff.manager, leave.id, 'approve-manager').expect(403);
    });
  });

  describe('xử lý đồng thời', () => {
    it('hai lần duyệt cấp 1 cùng lúc: một thành công, một bị 409', async () => {
      const leave = await submit(staff.employee, {
        startDate: '2027-07-05',
        endDate: '2027-07-06',
      });

      const results = await Promise.all([
        act(staff.manager, leave.id, 'approve-manager'),
        act(staff.manager, leave.id, 'approve-manager'),
      ]);

      expect(results.map((result) => result.status).sort()).toEqual([200, 409]);

      const stored = await prisma.leaveRequest.findUniqueOrThrow({
        where: { id: leave.id },
        select: { status: true, approvedByManagerId: true },
      });
      expect(stored).toEqual({
        status: 'APPROVED_BY_MANAGER',
        approvedByManagerId: staff.manager.id,
      });
    });

    it('duyệt và từ chối cùng lúc: chỉ một thao tác thắng', async () => {
      const leave = await submit(staff.employee, {
        startDate: '2027-07-12',
        endDate: '2027-07-13',
      });

      const results = await Promise.all([
        act(staff.manager, leave.id, 'approve-manager'),
        act(staff.manager, leave.id, 'reject'),
      ]);

      expect(results.map((result) => result.status).sort()).toEqual([200, 409]);
    });
  });
});
