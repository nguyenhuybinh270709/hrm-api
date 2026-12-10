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
  loginTokens,
  resetDatabase,
  seedStaff,
} from './helpers/test-app';

interface EmployeeData {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  role: string;
  status: string;
  baseSalary: string | null;
  department: { id: number; name: string } | null;
  jobTitle: { id: number; title: string } | null;
  manager: { id: number } | null;
}

interface DepartmentData {
  id: number;
  name: string;
  location: string;
}

interface JobTitleData {
  id: number;
  title: string;
}

const NEW_EMPLOYEE = {
  firstName: 'Nam',
  lastName: 'Vũ',
  email: 'Nam.Vu@Test.Local',
  password: 'Password@123',
  baseSalary: 1800,
};

describe('Departments, Job titles và Employees (e2e)', () => {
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

  function request(
    method: 'get' | 'post' | 'patch' | 'delete',
    path: string,
    user: TestUser,
  ): ReturnType<ReturnType<typeof api>['get']> {
    return api(app)[method](path).set('Authorization', bearer(user));
  }

  describe('Departments', () => {
    let department: DepartmentData;

    it('chỉ ADMIN được tạo phòng ban; HR và USER bị 403', async () => {
      const payload = {
        name: 'Phòng Kỹ thuật',
        budget: 500000,
        location: 'Hà Nội',
      };

      await request('post', '/departments', staff.hr).send(payload).expect(403);
      await request('post', '/departments', staff.employee)
        .send(payload)
        .expect(403);

      const response = await request('post', '/departments', staff.admin)
        .send(payload)
        .expect(201);
      department = bodyOf<ApiSuccess<DepartmentData>>(response).data;

      expect(department.name).toBe('Phòng Kỹ thuật');
    });

    it('trùng tên phòng ban trả 409', async () => {
      const response = await request('post', '/departments', staff.admin)
        .send({ name: 'Phòng Kỹ thuật', location: 'Đà Nẵng' })
        .expect(409);

      expect(bodyOf<ApiFailure>(response).success).toBe(false);
    });

    it('dữ liệu sai trả 400 (tên rỗng, ngân sách âm)', async () => {
      await request('post', '/departments', staff.admin)
        .send({ name: '', budget: -1, location: 'Hà Nội' })
        .expect(400);
    });

    it('HR và ADMIN xem được danh sách, USER bị 403', async () => {
      const response = await request('get', '/departments', staff.hr).expect(
        200,
      );

      expect(bodyOf<ApiSuccess<DepartmentData[]>>(response).data).toHaveLength(
        1,
      );
      await request('get', '/departments', staff.admin).expect(200);
      await request('get', '/departments', staff.employee).expect(403);
    });

    it('ADMIN cập nhật một phần; HR không được cập nhật', async () => {
      const response = await request(
        'patch',
        `/departments/${department.id}`,
        staff.admin,
      )
        .send({ location: 'TP. Hồ Chí Minh' })
        .expect(200);

      expect(bodyOf<ApiSuccess<DepartmentData>>(response).data.location).toBe(
        'TP. Hồ Chí Minh',
      );
      await request('patch', `/departments/${department.id}`, staff.hr)
        .send({ location: 'X' })
        .expect(403);
    });

    it('cập nhật hoặc xóa phòng ban không tồn tại trả 404', async () => {
      await request('patch', '/departments/999999', staff.admin)
        .send({ location: 'X' })
        .expect(404);
      await request('delete', '/departments/999999', staff.admin).expect(404);
    });

    it('không xóa được phòng ban còn nhân viên (400)', async () => {
      await prisma.employee.update({
        where: { id: staff.employee.id },
        data: { departmentId: department.id },
      });

      await request(
        'delete',
        `/departments/${department.id}`,
        staff.admin,
      ).expect(400);

      await prisma.employee.update({
        where: { id: staff.employee.id },
        data: { departmentId: null },
      });
    });

    it('ADMIN xóa được phòng ban trống', async () => {
      await request(
        'delete',
        `/departments/${department.id}`,
        staff.admin,
      ).expect(200);

      expect(await prisma.department.count()).toBe(0);
    });
  });

  describe('Job titles', () => {
    let jobTitle: JobTitleData;

    it('HR tạo chức danh; USER bị 403', async () => {
      const payload = {
        title: 'Software Engineer',
        salaryRangeMin: 1000,
        salaryRangeMax: 5000,
      };

      await request('post', '/job-titles', staff.employee)
        .send(payload)
        .expect(403);

      const response = await request('post', '/job-titles', staff.hr)
        .send(payload)
        .expect(201);
      jobTitle = bodyOf<ApiSuccess<JobTitleData>>(response).data;

      expect(jobTitle.title).toBe('Software Engineer');
    });

    it('khoảng lương sai (max < min) trả 400; trùng tên trả 409', async () => {
      const invalid = await request('post', '/job-titles', staff.hr)
        .send({ title: 'Tester', salaryRangeMin: 3000, salaryRangeMax: 1000 })
        .expect(400);

      expect(bodyOf<ApiFailure>(invalid).message).toBe(
        'Lương tối đa phải lớn hơn hoặc bằng lương tối thiểu',
      );
      await request('post', '/job-titles', staff.hr)
        .send({
          title: 'Software Engineer',
          salaryRangeMin: 1,
          salaryRangeMax: 2,
        })
        .expect(409);
    });

    it('cập nhật kiểm tra khoảng lương theo giá trị hiện có', async () => {
      await request('patch', `/job-titles/${jobTitle.id}`, staff.hr)
        .send({ salaryRangeMax: 500 })
        .expect(400);
      await request('patch', `/job-titles/${jobTitle.id}`, staff.hr)
        .send({ salaryRangeMax: 8000 })
        .expect(200);
    });

    it('cập nhật chức danh không tồn tại trả 404', async () => {
      const response = await request('patch', '/job-titles/999999', staff.hr)
        .send({ title: 'X' })
        .expect(404);

      expect(bodyOf<ApiFailure>(response).message).toBe(
        'Không tìm thấy chức danh có ID được yêu cầu',
      );
    });

    it('xem danh sách và xóa chức danh', async () => {
      const list = await request('get', '/job-titles', staff.admin).expect(200);

      expect(bodyOf<ApiSuccess<JobTitleData[]>>(list).data).toHaveLength(1);
      await request('delete', `/job-titles/${jobTitle.id}`, staff.hr).expect(
        200,
      );
      await request('delete', `/job-titles/${jobTitle.id}`, staff.hr).expect(
        404,
      );
    });
  });

  describe('Employees', () => {
    let created: EmployeeData;

    it('HR tạo nhân viên: chuẩn hóa email, mặc định USER/ACTIVE, không trả mật khẩu', async () => {
      const response = await request('post', '/employees', staff.hr)
        .send(NEW_EMPLOYEE)
        .expect(201);
      created = bodyOf<ApiSuccess<EmployeeData>>(response).data;

      expect(created.email).toBe('nam.vu@test.local');
      expect(created.role).toBe('USER');
      expect(created.status).toBe('ACTIVE');
      expect(Number(created.baseSalary)).toBe(1800);
      expect(JSON.stringify(created)).not.toContain('password');

      const login = await loginTokens(app, 'nam.vu@test.local');
      expect(login.access_token).toBeTruthy();
    });

    it('USER và MANAGER không tạo được nhân viên (403)', async () => {
      await request('post', '/employees', staff.employee)
        .send(NEW_EMPLOYEE)
        .expect(403);
      await request('post', '/employees', staff.manager)
        .send(NEW_EMPLOYEE)
        .expect(403);
    });

    it('trùng email trả 409; dữ liệu sai trả 400', async () => {
      await request('post', '/employees', staff.hr)
        .send(NEW_EMPLOYEE)
        .expect(409);
      await request('post', '/employees', staff.hr)
        .send({ ...NEW_EMPLOYEE, email: 'khac@test.local', baseSalary: 0 })
        .expect(400);
    });

    it('HR không được cấp vai trò ADMIN, ADMIN thì được', async () => {
      const payload = {
        ...NEW_EMPLOYEE,
        email: 'sep@test.local',
        role: 'ADMIN',
      };

      const denied = await request('post', '/employees', staff.hr)
        .send(payload)
        .expect(403);
      expect(bodyOf<ApiFailure>(denied).message).toBe(
        'Chỉ ADMIN mới được cấp vai trò ADMIN',
      );

      await request('post', '/employees', staff.admin)
        .send(payload)
        .expect(201);
    });

    it('quản lý trực tiếp phải là MANAGER đang hoạt động', async () => {
      const notManager = await request('post', '/employees', staff.hr)
        .send({
          ...NEW_EMPLOYEE,
          email: 'a@test.local',
          managerId: staff.employee.id,
        })
        .expect(400);
      expect(bodyOf<ApiFailure>(notManager).message).toBe(
        'Quản lý trực tiếp phải là nhân viên MANAGER đang hoạt động',
      );

      const valid = await request('post', '/employees', staff.hr)
        .send({
          ...NEW_EMPLOYEE,
          email: 'b@test.local',
          managerId: staff.manager.id,
        })
        .expect(201);
      expect(bodyOf<ApiSuccess<EmployeeData>>(valid).data.manager?.id).toBe(
        staff.manager.id,
      );
    });

    it('danh sách: tìm theo tên, lọc trạng thái, phân trang; USER bị 403', async () => {
      const search = await request(
        'get',
        '/employees?search=nam vũ',
        staff.hr,
      ).expect(200);
      const found = bodyOf<ApiSuccess<Page<EmployeeData>>>(search).data.items;
      expect(found.map((e) => e.id)).toContain(created.id);
      expect(found.every((e) => e.firstName === 'Nam')).toBe(true);

      const none = await request(
        'get',
        '/employees?search=khongcoai',
        staff.hr,
      ).expect(200);
      expect(bodyOf<ApiSuccess<Page<EmployeeData>>>(none).data.meta.total).toBe(
        0,
      );

      const paged = await request(
        'get',
        '/employees?page=2&limit=3',
        staff.admin,
      ).expect(200);
      const data = bodyOf<ApiSuccess<Page<EmployeeData>>>(paged).data;
      expect(data.items).toHaveLength(3);
      expect(data.meta.page).toBe(2);
      expect(data.meta.totalPages).toBe(Math.ceil(data.meta.total / 3));

      const terminated = await request(
        'get',
        '/employees?status=TERMINATED',
        staff.hr,
      ).expect(200);
      expect(
        bodyOf<ApiSuccess<Page<EmployeeData>>>(terminated).data.meta.total,
      ).toBe(0);

      await request('get', '/employees', staff.employee).expect(403);
      await request('get', '/employees?status=KHAC', staff.hr).expect(400);
    });

    it('HR cập nhật nhân viên thường; ID lạ trả 404', async () => {
      const response = await request(
        'patch',
        `/employees/${created.id}`,
        staff.hr,
      )
        .send({ lastName: 'Võ', baseSalary: 2100 })
        .expect(200);

      expect(bodyOf<ApiSuccess<EmployeeData>>(response).data.lastName).toBe(
        'Võ',
      );
      await request('patch', '/employees/999999', staff.hr)
        .send({ lastName: 'X' })
        .expect(404);
    });

    it('HR không được thao tác trên tài khoản ADMIN', async () => {
      const response = await request(
        'patch',
        `/employees/${staff.admin.id}`,
        staff.hr,
      )
        .send({ firstName: 'Hack' })
        .expect(403);

      expect(bodyOf<ApiFailure>(response).message).toBe(
        'Chỉ ADMIN mới được thao tác trên tài khoản ADMIN',
      );
    });

    it('không tự đổi vai trò/trạng thái của chính mình, không tự sa thải mình', async () => {
      await request('patch', `/employees/${staff.hr.id}`, staff.hr)
        .send({ role: 'USER' })
        .expect(403);
      await request('patch', `/employees/${staff.admin.id}`, staff.admin)
        .send({ status: 'INACTIVE' })
        .expect(403);

      const response = await request(
        'delete',
        `/employees/${staff.hr.id}`,
        staff.hr,
      ).expect(403);
      expect(bodyOf<ApiFailure>(response).message).toBe(
        'Bạn không thể tự sa thải chính mình',
      );
    });

    it('chặn vòng lặp trong cấp quản lý', async () => {
      await request('patch', `/employees/${staff.manager.id}`, staff.hr)
        .send({ managerId: staff.manager.id })
        .expect(400);

      await request('patch', `/employees/${staff.manager.id}`, staff.hr)
        .send({ managerId: staff.otherManager.id })
        .expect(200);

      const loop = await request(
        'patch',
        `/employees/${staff.otherManager.id}`,
        staff.hr,
      )
        .send({ managerId: staff.manager.id })
        .expect(400);
      expect(bodyOf<ApiFailure>(loop).message).toBe(
        'Thiết lập này tạo ra vòng lặp trong cấp quản lý',
      );

      await request('patch', `/employees/${staff.manager.id}`, staff.hr)
        .send({ managerId: null })
        .expect(200);
    });

    it('cho nghỉ việc: TERMINATED, thu hồi token, gỡ quản lý khỏi cấp dưới', async () => {
      const tokens = await loginTokens(app, 'manager@test.local');

      const response = await request(
        'delete',
        `/employees/${staff.manager.id}`,
        staff.hr,
      ).expect(200);
      expect(bodyOf<ApiSuccess<EmployeeData>>(response).data.status).toBe(
        'TERMINATED',
      );

      await api(app)
        .post('/auth/refresh')
        .send({ refresh_token: tokens.refresh_token })
        .expect(401);
      await api(app)
        .post('/auth/login')
        .send({ email: 'manager@test.local', password: 'Password@123' })
        .expect(403);

      const subordinate = await prisma.employee.findUniqueOrThrow({
        where: { id: staff.employee.id },
        select: { managerId: true },
      });
      expect(subordinate.managerId).toBeNull();
    });

    it('GET /profile phản ánh thay đổi mới nhất của chính mình', async () => {
      const response = await request('get', '/profile', staff.employee).expect(
        200,
      );

      expect(
        bodyOf<ApiSuccess<EmployeeData>>(response).data.manager,
      ).toBeNull();
    });
  });
});
