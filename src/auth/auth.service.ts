import {
  ConflictException,
  ForbiddenException,
  Injectable,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { createHash, randomBytes } from 'node:crypto';
import { SALT_ROUNDS } from '../common/constants/security.constant';
import { Role, isRole } from '../common/enums/role.enum';
import { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import { EnvironmentVariables } from '../config/env.validation';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RegisterDto } from './dto/register.dto';

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const INVALID_REFRESH_TOKEN = 'Refresh token không hợp lệ hoặc đã hết hạn';

const SAFE_EMPLOYEE_SELECT = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  role: true,
  status: true,
  createdAt: true,
} satisfies Prisma.EmployeeSelect;

export type SafeEmployee = Prisma.EmployeeGetPayload<{
  select: typeof SAFE_EMPLOYEE_SELECT;
}>;

export interface AuthTokens {
  access_token: string;
  refresh_token: string;
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

@Injectable()
export class AuthService implements OnModuleInit {
  private dummyHash = '';

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService<EnvironmentVariables, true>,
  ) {}

  async onModuleInit(): Promise<void> {
    this.dummyHash = await bcrypt.hash('dummy-password', SALT_ROUNDS);
  }

  async register(dto: RegisterDto): Promise<SafeEmployee> {
    const existing = await this.prisma.employee.findUnique({
      where: { email: dto.email },
      select: { id: true },
    });

    if (existing) {
      throw new ConflictException('Email đã được sử dụng');
    }

    const password = await bcrypt.hash(dto.password, SALT_ROUNDS);

    return this.prisma.employee.create({
      data: {
        firstName: dto.firstName,
        lastName: dto.lastName,
        email: dto.email,
        password,
        role: Role.USER,
      },
      select: SAFE_EMPLOYEE_SELECT,
    });
  }

  async validateUser(
    email: string,
    password: string,
  ): Promise<AuthenticatedUser | null> {
    const employee = await this.prisma.employee.findUnique({
      where: { email: email.trim().toLowerCase() },
    });

    const matched = await bcrypt.compare(
      password,
      employee?.password ?? this.dummyHash,
    );

    if (!employee || !matched || !isRole(employee.role)) {
      return null;
    }

    if (employee.status !== 'ACTIVE') {
      throw new ForbiddenException('Tài khoản đã bị vô hiệu hóa');
    }

    return { id: employee.id, email: employee.email, role: employee.role };
  }

  login(user: AuthenticatedUser): Promise<AuthTokens> {
    return this.issueTokens(user);
  }

  async refresh(refreshToken: string): Promise<AuthTokens> {
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: hashToken(refreshToken) },
      include: { employee: true },
    });

    if (!stored || stored.revokedAt || stored.expiresAt <= new Date()) {
      throw new UnauthorizedException(INVALID_REFRESH_TOKEN);
    }

    const { employee } = stored;

    if (employee.status !== 'ACTIVE' || !isRole(employee.role)) {
      throw new UnauthorizedException(INVALID_REFRESH_TOKEN);
    }

    const revoked = await this.prisma.refreshToken.updateMany({
      where: { id: stored.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    if (revoked.count === 0) {
      throw new UnauthorizedException(INVALID_REFRESH_TOKEN);
    }

    return this.issueTokens({
      id: employee.id,
      email: employee.email,
      role: employee.role,
    });
  }

  async logout(userId: number, refreshToken: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: {
        tokenHash: hashToken(refreshToken),
        employeeId: userId,
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });
  }

  private async issueTokens(user: AuthenticatedUser): Promise<AuthTokens> {
    const accessToken = await this.jwtService.signAsync({
      id: user.id,
      email: user.email,
      role: user.role,
    });

    const refreshToken = randomBytes(48).toString('hex');
    const ttlDays = this.config.get('REFRESH_TOKEN_TTL_DAYS', { infer: true });

    await this.prisma.refreshToken.create({
      data: {
        employeeId: user.id,
        tokenHash: hashToken(refreshToken),
        expiresAt: new Date(Date.now() + ttlDays * MS_PER_DAY),
      },
    });

    return { access_token: accessToken, refresh_token: refreshToken };
  }
}
