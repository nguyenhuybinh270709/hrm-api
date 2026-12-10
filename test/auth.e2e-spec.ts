import type { INestApplication } from '@nestjs/common';
import { Role } from '../src/common/enums/role.enum';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  ApiFailure,
  ApiSuccess,
  DEFAULT_PASSWORD,
  Page,
  Tokens,
  api,
  bearer,
  bodyOf,
  createTestApp,
  createUser,
  loginTokens,
  resetDatabase,
  seedStaff,
  TestStaff,
} from './helpers/test-app';

interface ProfileData {
  id: number;
  email: string;
  role: string;
}

interface RegisteredData {
  id: number;
  email: string;
  role: string;
  password?: string;
}

describe('Auth (e2e)', () => {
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

  describe('bảo mật chung', () => {
    it('GET /health công khai và bọc response theo chuẩn', async () => {
      const response = await api(app).get('/health').expect(200);
      const body =
        bodyOf<ApiSuccess<{ status: string; database: string }>>(response);

      expect(body.success).toBe(true);
      expect(body.statusCode).toBe(200);
      expect(body.data).toEqual({ status: 'ok', database: 'up' });
      expect(Number.isNaN(Date.parse(body.timestamp))).toBe(false);
    });

    it('helmet ẩn X-Powered-By và thêm header bảo mật', async () => {
      const response = await api(app).get('/health').expect(200);

      expect(response.headers['x-powered-by']).toBeUndefined();
      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['x-frame-options']).toBeDefined();
    });

    it('CORS chỉ cho phép origin khai báo trong .env', async () => {
      const allowed = await api(app)
        .get('/health')
        .set('Origin', 'http://localhost:5173');
      const denied = await api(app)
        .get('/health')
        .set('Origin', 'http://evil.example');

      expect(allowed.headers['access-control-allow-origin']).toBe(
        'http://localhost:5173',
      );
      expect(denied.headers['access-control-allow-origin']).toBeUndefined();
    });

    it('Swagger có tại /api/docs và mô tả cả khai báo Bearer', async () => {
      await api(app).get('/api/docs').expect(200);

      const spec = await api(app).get('/api/docs-json').expect(200);
      const document = bodyOf<{
        components: { securitySchemes: Record<string, { scheme: string }> };
        paths: Record<string, unknown>;
      }>(spec);

      expect(document.components.securitySchemes.bearer.scheme).toBe('bearer');
      expect(Object.keys(document.paths)).toEqual(
        expect.arrayContaining([
          '/auth/login',
          '/leave-requests',
          '/payrolls/process',
          '/audit-logs',
        ]),
      );
    });

    it('route không tồn tại trả lỗi theo định dạng chuẩn', async () => {
      const response = await api(app).get('/khong-ton-tai').expect(404);
      const body = bodyOf<ApiFailure>(response);

      expect(body.success).toBe(false);
      expect(body.statusCode).toBe(404);
      expect(body.error).toBe('Not Found');
    });
  });

  describe('POST /auth/register', () => {
    const payload = {
      firstName: 'Lan',
      lastName: 'Đỗ',
      email: 'Lan.Do@Test.Local',
      password: 'Password@123',
    };

    it('tạo tài khoản USER, chuẩn hóa email, không trả mật khẩu', async () => {
      const response = await api(app)
        .post('/auth/register')
        .send(payload)
        .expect(201);
      const body = bodyOf<ApiSuccess<RegisteredData>>(response);

      expect(body.data.email).toBe('lan.do@test.local');
      expect(body.data.role).toBe(Role.USER);
      expect(body.data.password).toBeUndefined();
      expect(JSON.stringify(response.body)).not.toContain('Password@123');
    });

    it('mật khẩu được băm bằng bcrypt trong database', async () => {
      const stored = await prisma.employee.findUniqueOrThrow({
        where: { email: 'lan.do@test.local' },
        select: { password: true },
      });

      expect(stored.password).toMatch(/^\$2[aby]\$10\$/);
      expect(stored.password).not.toBe(payload.password);
    });

    it('trùng email (không phân biệt hoa thường) trả 409', async () => {
      const response = await api(app)
        .post('/auth/register')
        .send({ ...payload, email: 'LAN.DO@test.local' })
        .expect(409);

      expect(bodyOf<ApiFailure>(response).message).toBe(
        'Email đã được sử dụng',
      );
    });

    it('dữ liệu sai trả 400 kèm danh sách lỗi', async () => {
      const response = await api(app)
        .post('/auth/register')
        .send({
          firstName: '',
          lastName: 'X',
          email: 'khong-phai-email',
          password: '123',
        })
        .expect(400);
      const body = bodyOf<ApiFailure>(response);

      expect(body.message).toBe('Dữ liệu gửi lên không hợp lệ');
      expect(body.errors).toEqual(
        expect.arrayContaining([
          'Email không hợp lệ',
          'Mật khẩu phải có ít nhất 8 ký tự',
        ]),
      );
    });

    it('không cho tự cấp vai trò ADMIN qua trường thừa', async () => {
      const response = await api(app)
        .post('/auth/register')
        .send({ ...payload, email: 'hacker@test.local', role: 'ADMIN' })
        .expect(400);

      expect(bodyOf<ApiFailure>(response).errors).toEqual(
        expect.arrayContaining(['property role should not exist']),
      );
    });
  });

  describe('POST /auth/login', () => {
    it('đăng nhập đúng trả access_token và refresh_token', async () => {
      const tokens = await loginTokens(app, 'employee@test.local');

      expect(tokens.access_token.split('.')).toHaveLength(3);
      expect(tokens.refresh_token).toMatch(/^[0-9a-f]{64,}$/);
    });

    it('JWT chỉ chứa id, email, role (không có dữ liệu nhạy cảm)', async () => {
      const tokens = await loginTokens(app, 'employee@test.local');
      const payload = JSON.parse(
        Buffer.from(tokens.access_token.split('.')[1], 'base64url').toString(),
      ) as Record<string, unknown>;

      expect(Object.keys(payload).sort()).toEqual([
        'email',
        'exp',
        'iat',
        'id',
        'role',
      ]);
      expect(payload.email).toBe('employee@test.local');
    });

    it('lưu refresh token dưới dạng băm, không lưu bản gốc', async () => {
      const tokens = await loginTokens(app, 'employee@test.local');
      const stored = await prisma.refreshToken.findMany({
        where: { employeeId: staff.employee.id },
        select: { tokenHash: true },
      });

      expect(stored.length).toBeGreaterThan(0);
      expect(stored.map((row) => row.tokenHash)).not.toContain(
        tokens.refresh_token,
      );
    });

    it('sai mật khẩu và email không tồn tại cùng trả 401, cùng thông báo', async () => {
      const wrongPassword = await api(app)
        .post('/auth/login')
        .send({ email: 'employee@test.local', password: 'sai-mat-khau' })
        .expect(401);
      const unknownEmail = await api(app)
        .post('/auth/login')
        .send({ email: 'khong-co@test.local', password: DEFAULT_PASSWORD })
        .expect(401);

      expect(bodyOf<ApiFailure>(wrongPassword).message).toBe(
        'Email hoặc mật khẩu không đúng',
      );
      expect(bodyOf<ApiFailure>(unknownEmail).message).toBe(
        'Email hoặc mật khẩu không đúng',
      );
    });

    it('tài khoản đã nghỉ việc không đăng nhập được (403)', async () => {
      await createUser(prisma, {
        email: 'gone@test.local',
        role: Role.USER,
        status: 'TERMINATED',
      });

      const response = await api(app)
        .post('/auth/login')
        .send({ email: 'gone@test.local', password: DEFAULT_PASSWORD })
        .expect(403);

      expect(bodyOf<ApiFailure>(response).message).toBe(
        'Tài khoản đã bị vô hiệu hóa',
      );
    });
  });

  describe('xác thực bằng Bearer token', () => {
    it('không gửi token trả 401', async () => {
      const response = await api(app).get('/profile').expect(401);

      expect(bodyOf<ApiFailure>(response).success).toBe(false);
    });

    it('token giả trả 401', async () => {
      await api(app)
        .get('/profile')
        .set('Authorization', 'Bearer abc.def.ghi')
        .expect(401);
    });

    it('GET /profile trả đúng hồ sơ của người đang đăng nhập', async () => {
      const response = await api(app)
        .get('/profile')
        .set('Authorization', bearer(staff.employee))
        .expect(200);
      const body = bodyOf<ApiSuccess<ProfileData>>(response);

      expect(body.data.id).toBe(staff.employee.id);
      expect(body.data.email).toBe('employee@test.local');
      expect(JSON.stringify(body.data)).not.toContain('password');
    });
  });

  describe('phân quyền theo vai trò', () => {
    it('USER và MANAGER không xem được danh sách nhân viên (403)', async () => {
      await api(app)
        .get('/employees')
        .set('Authorization', bearer(staff.employee))
        .expect(403);
      await api(app)
        .get('/employees')
        .set('Authorization', bearer(staff.manager))
        .expect(403);
    });

    it('HR_MANAGER và ADMIN xem được danh sách nhân viên', async () => {
      const hr = await api(app)
        .get('/employees')
        .set('Authorization', bearer(staff.hr))
        .expect(200);
      await api(app)
        .get('/employees')
        .set('Authorization', bearer(staff.admin))
        .expect(200);

      expect(
        bodyOf<ApiSuccess<Page<unknown>>>(hr).data.meta.total,
      ).toBeGreaterThanOrEqual(6);
    });
  });

  describe('POST /auth/refresh và /auth/logout', () => {
    it('refresh trả cặp token mới và thu hồi token cũ (xoay vòng)', async () => {
      const first = await loginTokens(app, 'lonely@test.local');

      const refreshed = await api(app)
        .post('/auth/refresh')
        .send({ refresh_token: first.refresh_token })
        .expect(200);
      const second = bodyOf<ApiSuccess<Tokens>>(refreshed).data;

      expect(second.refresh_token).not.toBe(first.refresh_token);

      await api(app)
        .post('/auth/refresh')
        .send({ refresh_token: first.refresh_token })
        .expect(401);
    });

    it('refresh token lạ trả 401', async () => {
      const response = await api(app)
        .post('/auth/refresh')
        .send({ refresh_token: 'khong-ton-tai' })
        .expect(401);

      expect(bodyOf<ApiFailure>(response).message).toBe(
        'Refresh token không hợp lệ hoặc đã hết hạn',
      );
    });

    it('thiếu refresh_token trả 400', async () => {
      await api(app).post('/auth/refresh').send({}).expect(400);
    });

    it('logout thu hồi refresh token đang dùng', async () => {
      const tokens = await loginTokens(app, 'lonely@test.local');

      await api(app)
        .post('/auth/logout')
        .set('Authorization', `Bearer ${tokens.access_token}`)
        .send({ refresh_token: tokens.refresh_token })
        .expect(200);

      await api(app)
        .post('/auth/refresh')
        .send({ refresh_token: tokens.refresh_token })
        .expect(401);
    });

    it('logout cần đăng nhập', async () => {
      await api(app)
        .post('/auth/logout')
        .send({ refresh_token: 'bat-ky' })
        .expect(401);
    });

    it('nhân viên bị cho nghỉ việc không refresh được nữa', async () => {
      const victim = await createUser(prisma, {
        email: 'victim@test.local',
        role: Role.USER,
      });
      const tokens = await loginTokens(app, 'victim@test.local');

      await api(app)
        .delete(`/employees/${victim}`)
        .set('Authorization', bearer(staff.hr))
        .expect(200);

      await api(app)
        .post('/auth/refresh')
        .send({ refresh_token: tokens.refresh_token })
        .expect(401);
    });
  });
});
