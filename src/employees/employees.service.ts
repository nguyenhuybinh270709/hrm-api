import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { SALT_ROUNDS } from '../common/constants/security.constant';
import { EmployeeStatus } from '../common/enums/employee-status.enum';
import { Role } from '../common/enums/role.enum';
import { ActorContext } from '../common/interfaces/actor-context.interface';
import { Paginated } from '../common/interfaces/paginated.interface';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateEmployeeDto } from './dto/create-employee.dto';
import { ListEmployeesQueryDto } from './dto/list-employees.query';
import { UpdateEmployeeDto } from './dto/update-employee.dto';
import { EMPLOYEE_SELECT, EmployeeView } from './employee.select';

const NOT_FOUND_MESSAGE = 'Không tìm thấy nhân viên có ID được yêu cầu';
const MAX_MANAGER_CHAIN_DEPTH = 50;

@Injectable()
export class EmployeesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(
    query: ListEmployeesQueryDto,
  ): Promise<Paginated<EmployeeView>> {
    const terms = (query.search ?? '').split(/\s+/).filter(Boolean);

    const where: Prisma.EmployeeWhereInput = {
      departmentId: query.departmentId,
      status: query.status,
      AND: terms.map((term) => ({
        OR: [
          {
            firstName: {
              contains: term,
              mode: Prisma.QueryMode.insensitive,
            },
          },
          {
            lastName: {
              contains: term,
              mode: Prisma.QueryMode.insensitive,
            },
          },
        ],
      })),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.employee.findMany({
        where,
        select: EMPLOYEE_SELECT,
        orderBy: { id: 'asc' },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.employee.count({ where }),
    ]);

    return {
      items,
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }

  async getProfile(userId: number): Promise<EmployeeView> {
    const employee = await this.prisma.employee.findUnique({
      where: { id: userId },
      select: EMPLOYEE_SELECT,
    });

    if (!employee) {
      throw new NotFoundException(NOT_FOUND_MESSAGE);
    }

    return employee;
  }

  async create(
    dto: CreateEmployeeDto,
    actor: ActorContext,
  ): Promise<EmployeeView> {
    this.assertCanAssignRole(actor, dto.role ?? Role.USER);
    await this.assertValidManager(dto.managerId, null);

    const password = await bcrypt.hash(dto.password, SALT_ROUNDS);

    return this.prisma.runAsActor(actor, (tx) =>
      tx.employee.create({
        data: {
          firstName: dto.firstName,
          lastName: dto.lastName,
          email: dto.email,
          password,
          role: dto.role ?? Role.USER,
          departmentId: dto.departmentId,
          jobTitleId: dto.jobTitleId,
          managerId: dto.managerId,
          baseSalary: dto.baseSalary,
          status: dto.status ?? EmployeeStatus.ACTIVE,
        },
        select: EMPLOYEE_SELECT,
      }),
    );
  }

  async update(
    id: number,
    dto: UpdateEmployeeDto,
    actor: ActorContext,
  ): Promise<EmployeeView> {
    const target = await this.findTargetOrThrow(id);

    if (actor.role !== Role.ADMIN && target.role === String(Role.ADMIN)) {
      throw new ForbiddenException(
        'Chỉ ADMIN mới được thao tác trên tài khoản ADMIN',
      );
    }

    if (dto.role !== undefined) {
      this.assertCanAssignRole(actor, dto.role);
    }

    if (
      id === actor.userId &&
      (dto.role !== undefined || dto.status !== undefined)
    ) {
      throw new ForbiddenException(
        'Bạn không thể tự thay đổi vai trò hoặc trạng thái của chính mình',
      );
    }

    if (dto.managerId !== undefined) {
      await this.assertValidManager(dto.managerId, id);
    }

    const password = dto.password
      ? await bcrypt.hash(dto.password, SALT_ROUNDS)
      : undefined;

    return this.prisma.runAsActor(actor, async (tx) => {
      const updated = await tx.employee.update({
        where: { id },
        data: {
          firstName: dto.firstName,
          lastName: dto.lastName,
          email: dto.email,
          password,
          role: dto.role,
          departmentId: dto.departmentId,
          jobTitleId: dto.jobTitleId,
          managerId: dto.managerId,
          baseSalary: dto.baseSalary,
          status: dto.status,
        },
        select: EMPLOYEE_SELECT,
      });

      if (dto.status !== undefined && dto.status !== EmployeeStatus.ACTIVE) {
        await tx.refreshToken.updateMany({
          where: { employeeId: id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }

      if (dto.status === EmployeeStatus.TERMINATED) {
        await tx.employee.updateMany({
          where: { managerId: id },
          data: { managerId: null },
        });
      }

      return updated;
    });
  }

  remove(id: number, actor: ActorContext): Promise<EmployeeView> {
    if (id === actor.userId) {
      throw new ForbiddenException('Bạn không thể tự sa thải chính mình');
    }

    return this.update(id, { status: EmployeeStatus.TERMINATED }, actor);
  }

  private async findTargetOrThrow(
    id: number,
  ): Promise<{ id: number; role: string }> {
    const target = await this.prisma.employee.findUnique({
      where: { id },
      select: { id: true, role: true },
    });

    if (!target) {
      throw new NotFoundException(NOT_FOUND_MESSAGE);
    }

    return target;
  }

  private assertCanAssignRole(actor: ActorContext, role: Role): void {
    if (role === Role.ADMIN && actor.role !== Role.ADMIN) {
      throw new ForbiddenException('Chỉ ADMIN mới được cấp vai trò ADMIN');
    }
  }

  private async assertValidManager(
    managerId: number | null | undefined,
    employeeId: number | null,
  ): Promise<void> {
    if (managerId === undefined || managerId === null) {
      return;
    }

    if (managerId === employeeId) {
      throw new BadRequestException(
        'Nhân viên không thể là quản lý của chính mình',
      );
    }

    const manager = await this.prisma.employee.findUnique({
      where: { id: managerId },
      select: { role: true, status: true, managerId: true },
    });

    if (
      !manager ||
      manager.role !== String(Role.MANAGER) ||
      manager.status !== String(EmployeeStatus.ACTIVE)
    ) {
      throw new BadRequestException(
        'Quản lý trực tiếp phải là nhân viên MANAGER đang hoạt động',
      );
    }

    if (employeeId === null) {
      return;
    }

    let currentId = manager.managerId;
    let depth = 0;

    while (currentId !== null && depth < MAX_MANAGER_CHAIN_DEPTH) {
      if (currentId === employeeId) {
        throw new BadRequestException(
          'Thiết lập này tạo ra vòng lặp trong cấp quản lý',
        );
      }

      const parent = await this.prisma.employee.findUnique({
        where: { id: currentId },
        select: { managerId: true },
      });

      currentId = parent?.managerId ?? null;
      depth += 1;
    }
  }
}
