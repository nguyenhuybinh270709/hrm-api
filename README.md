# HRM API

Hệ thống quản lý nhân sự (Human Resource Management) xây dựng bằng NestJS, PostgreSQL và Prisma: quản lý nhân viên, phòng ban, chức danh, nghỉ phép hai cấp duyệt, bảng lương tự động và nhật ký thay đổi ở tầng cơ sở dữ liệu.

## Công nghệ

- NestJS 11, TypeScript strict
- PostgreSQL 15, Prisma 7 (adapter `pg`)
- Passport (Local, JWT), `@nestjs/jwt`, Bcrypt
- Helmet, CORS, class-validator, class-transformer
- Swagger (`@nestjs/swagger`)
- Jest, Supertest
- Docker, Docker Compose

## Yêu cầu

- Node.js 22 trở lên
- pnpm
- Docker Desktop

## Cấu hình môi trường

Sao chép `.env.example` thành `.env`:

| Biến                     | Ý nghĩa                                             | Ví dụ                                                                    |
| ------------------------ | --------------------------------------------------- | ------------------------------------------------------------------------ |
| `PORT`                   | Cổng chạy ứng dụng                                  | `3000`                                                                   |
| `DATABASE_URL`           | Chuỗi kết nối PostgreSQL                            | `postgresql://hrm_user:hrm_password@localhost:5433/hrm_db?schema=public` |
| `CORS_ORIGINS`           | Danh sách origin được phép, ngăn cách bằng dấu phẩy | `http://localhost:5173`                                                  |
| `JWT_SECRET`             | Khóa ký JWT, tối thiểu 32 ký tự                     |                                                                          |
| `JWT_ACCESS_TTL_SECONDS` | Thời hạn access token                               | `900`                                                                    |
| `REFRESH_TOKEN_TTL_DAYS` | Thời hạn refresh token                              | `7`                                                                      |

## Chạy ở chế độ phát triển

```bash
pnpm install
pnpm docker:up
pnpm exec prisma migrate deploy
pnpm db:seed
pnpm start:dev
```

- Ứng dụng: `http://localhost:3000`
- Tài liệu API (Swagger): `http://localhost:3000/api/docs`
- Kiểm tra sức khỏe: `GET /health`

## Tài khoản mẫu (sau khi seed)

Mật khẩu chung: `Password@123`

| Email               | Vai trò    |
| ------------------- | ---------- |
| `admin@hrm.local`   | ADMIN      |
| `hr@hrm.local`      | HR_MANAGER |
| `manager@hrm.local` | MANAGER    |
| `user@hrm.local`    | USER       |

Trong Swagger, gọi `POST /auth/login`, sao chép `access_token`, bấm **Authorize** rồi dán token.

## Chạy toàn bộ bằng Docker

```powershell
$env:JWT_SECRET = "chuoi-ngau-nhien-it-nhat-32-ky-tu"
pnpm docker:app
```

Lệnh này build image, khởi động PostgreSQL, chạy migration (`migrate`) rồi mới khởi động `api`. Dữ liệu mẫu chưa có sẵn trong container; chạy `pnpm db:seed` từ máy host (PostgreSQL mở ở cổng `5433`).

Dừng hệ thống:

```bash
pnpm docker:down
```

Xóa luôn dữ liệu: `docker compose --profile app down -v`.

## Kiểm thử

```bash
pnpm test
pnpm test:e2e
pnpm test:cov
```

- `pnpm test`: unit test (Jest, mock Prisma).
- `pnpm test:e2e`: chạy trên database riêng `hrm_test` (tự tạo và tự migrate). Cần PostgreSQL đang chạy (`pnpm docker:up`). Tên database bắt buộc kết thúc bằng `_test`.
- `pnpm test:cov`: chạy cả hai và kiểm tra ngưỡng coverage 70%.

## Cấu trúc thư mục

```
src/
  auth/            đăng ký, đăng nhập, refresh, logout, strategy JWT/Local
  employees/       nhân sự và /profile
  departments/     phòng ban
  job-titles/      chức danh
  leave-requests/  nghỉ phép, duyệt hai cấp
  payrolls/        tính lương tự động
  audit-logs/      xem nhật ký thay đổi
  common/          decorator, guard, interceptor, filter, middleware, DTO dùng chung
  prisma/          PrismaService
  health/          GET /health
prisma/            schema, migration (kèm trigger audit), seed
test/              E2E
```

## Request lifecycle

```
Middleware (Helmet, CORS, Logger)
  → JwtAuthGuard → RolesGuard
    → Interceptor (Logging, TransformResponse)
      → ValidationPipe (whitelist, forbidNonWhitelisted, transform)
        → Controller → Service → Prisma → PostgreSQL
Lỗi ở bất kỳ tầng nào → HttpExceptionFilter
```

## Phân quyền

| Vai trò    | Quyền chính                                                       |
| ---------- | ----------------------------------------------------------------- |
| USER       | Xem hồ sơ và phiếu lương của mình, nộp đơn nghỉ phép              |
| MANAGER    | Duyệt cấp 1 đơn nghỉ của nhân viên trực tiếp                      |
| HR_MANAGER | CRUD nhân sự, chức danh, duyệt cấp 2, tính lương, đánh dấu đã trả |
| ADMIN      | Toàn quyền nhân sự, quản lý phòng ban, xem audit log              |

## Nhật ký thay đổi (audit)

Trigger PL/pgSQL trên `employees` và `payrolls` ghi vào `audit_logs` (JSONB cũ/mới, bỏ trường `password`). Service đặt `app.current_user_id` và `app.current_ip` trong transaction để trigger biết người thực hiện.
