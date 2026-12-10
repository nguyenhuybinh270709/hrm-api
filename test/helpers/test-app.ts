import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import type { Server } from 'node:http';
import request from 'supertest';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import { Role } from '../../src/common/enums/role.enum';
import { PrismaService } from '../../src/prisma/prisma.service';

export const DEFAULT_PASSWORD = 'Password@123';

export interface ApiSuccess<T> {
  success: true;
  statusCode: number;
  data: T;
  timestamp: string;
}

export interface ApiFailure {
  success: false;
  statusCode: number;
  message: string;
  error: string;
  errors?: string[];
  timestamp: string;
}

export interface Page<T> {
  items: T[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

export interface Tokens {
  access_token: string;
  refresh_token: string;
}

export interface TestUser {
  id: number;
  email: string;
  token: string;
}

export interface TestStaff {
  admin: TestUser;
  hr: TestUser;
  manager: TestUser;
  otherManager: TestUser;
  employee: TestUser;
  lonely: TestUser;
}

interface NewUser {
  email: string;
  role: Role;
  firstName?: string;
  lastName?: string;
  managerId?: number;
  baseSalary?: number;
  status?: 'ACTIVE' | 'INACTIVE' | 'TERMINATED';
}

export async function createTestApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();
  return app;
}

export function api(app: INestApplication): ReturnType<typeof request> {
  return request(app.getHttpServer() as Server);
}

export function bodyOf<T>(response: { body: unknown }): T {
  return response.body as T;
}

export async function resetDatabase(prisma: PrismaService): Promise<void> {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE audit_logs, payrolls, leave_requests, refresh_tokens, employees, departments, job_titles RESTART IDENTITY CASCADE',
  );
}

export async function createUser(
  prisma: PrismaService,
  input: NewUser,
): Promise<number> {
  const password = await bcrypt.hash(DEFAULT_PASSWORD, 4);
  const created = await prisma.employee.create({
    data: {
      firstName: input.firstName ?? 'Test',
      lastName: input.lastName ?? input.role,
      email: input.email,
      password,
      role: input.role,
      managerId: input.managerId,
      baseSalary: input.baseSalary,
      status: input.status ?? 'ACTIVE',
    },
    select: { id: true },
  });
  return created.id;
}

export async function loginTokens(
  app: INestApplication,
  email: string,
  password: string = DEFAULT_PASSWORD,
): Promise<Tokens> {
  const response = await api(app)
    .post('/auth/login')
    .send({ email, password })
    .expect(200);
  return bodyOf<ApiSuccess<Tokens>>(response).data;
}

async function userWithToken(
  app: INestApplication,
  prisma: PrismaService,
  input: NewUser,
): Promise<TestUser> {
  const id = await createUser(prisma, input);
  const tokens = await loginTokens(app, input.email);
  return { id, email: input.email, token: tokens.access_token };
}

export async function seedStaff(
  app: INestApplication,
  prisma: PrismaService,
): Promise<TestStaff> {
  const admin = await userWithToken(app, prisma, {
    email: 'admin@test.local',
    role: Role.ADMIN,
    firstName: 'An',
    baseSalary: 4000,
  });
  const hr = await userWithToken(app, prisma, {
    email: 'hr@test.local',
    role: Role.HR_MANAGER,
    firstName: 'Hà',
    baseSalary: 3000,
  });
  const manager = await userWithToken(app, prisma, {
    email: 'manager@test.local',
    role: Role.MANAGER,
    firstName: 'Minh',
    baseSalary: 3500,
  });
  const otherManager = await userWithToken(app, prisma, {
    email: 'manager2@test.local',
    role: Role.MANAGER,
    firstName: 'Khoa',
    baseSalary: 3500,
  });
  const employee = await userWithToken(app, prisma, {
    email: 'employee@test.local',
    role: Role.USER,
    firstName: 'Uyên',
    managerId: manager.id,
    baseSalary: 2200,
  });
  const lonely = await userWithToken(app, prisma, {
    email: 'lonely@test.local',
    role: Role.USER,
    firstName: 'Bảo',
    baseSalary: 2000,
  });

  return { admin, hr, manager, otherManager, employee, lonely };
}

export function bearer(user: TestUser): string {
  return `Bearer ${user.token}`;
}
