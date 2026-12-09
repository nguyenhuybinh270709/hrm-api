import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Role } from '../common/enums/role.enum';
import { EmployeeStatus } from '../common/enums/employee-status.enum';
import { ActorContext } from '../common/interfaces/actor-context.interface';
import { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import { Paginated } from '../common/interfaces/paginated.interface';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ListPayrollsQueryDto } from './dto/list-payrolls.query';
import { ProcessPayrollDto } from './dto/process-payroll.dto';
import {
  calculateDeduction,
  countInvalidLeaveDays,
  LeaveSpan,
} from './payroll-calculator';
import { PayrollStatus } from './payroll.constants';
import {
  PAYROLL_SELECT,
  PayrollView,
  ProcessPayrollResult,
} from './payroll.select';

const FULL_ACCESS_ROLES: readonly string[] = [
  String(Role.HR_MANAGER),
  String(Role.ADMIN),
];

const NOT_FOUND_MESSAGE = 'Không tìm thấy phiếu lương có ID được yêu cầu';

function toUtcDate(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

@Injectable()
export class PayrollsService {
  constructor(private readonly prisma: PrismaService) {}

  async process(
    dto: ProcessPayrollDto,
    actor: ActorContext,
  ): Promise<ProcessPayrollResult> {
    const periodStart = toUtcDate(dto.payPeriodStart);
    const periodEnd = toUtcDate(dto.payPeriodEnd);

    if (periodEnd.getTime() < periodStart.getTime()) {
      throw new BadRequestException(
        'Ngày kết thúc kỳ lương không được trước ngày bắt đầu',
      );
    }

    const activeEmployees = await this.prisma.employee.findMany({
      where: { status: EmployeeStatus.ACTIVE },
      select: { id: true, baseSalary: true },
    });

    const withSalary = activeEmployees.flatMap((employee) =>
      employee.baseSalary !== null && employee.baseSalary.gt(0)
        ? [{ id: employee.id, baseSalary: employee.baseSalary }]
        : [],
    );
    const skippedNoSalary = activeEmployees.length - withSalary.length;

    const existing = await this.prisma.payroll.findMany({
      where: {
        employeeId: { in: withSalary.map((employee) => employee.id) },
        payPeriodStart: { lte: periodEnd },
        payPeriodEnd: { gte: periodStart },
      },
      select: { employeeId: true },
    });
    const alreadyPaid = new Set(existing.map((payroll) => payroll.employeeId));
    const targets = withSalary.filter(
      (employee) => !alreadyPaid.has(employee.id),
    );

    const base: ProcessPayrollResult = {
      payPeriodStart: dto.payPeriodStart,
      payPeriodEnd: dto.payPeriodEnd,
      created: 0,
      skippedExisting: alreadyPaid.size,
      skippedNoSalary,
      payrolls: [],
    };

    if (targets.length === 0) {
      return base;
    }

    const targetIds = targets.map((employee) => employee.id);
    const leaves = await this.prisma.leaveRequest.findMany({
      where: {
        employeeId: { in: targetIds },
        startDate: { lte: periodEnd },
        endDate: { gte: periodStart },
      },
      select: {
        employeeId: true,
        startDate: true,
        endDate: true,
        status: true,
      },
    });

    const leavesByEmployee = new Map<number, LeaveSpan[]>();
    for (const leave of leaves) {
      const list = leavesByEmployee.get(leave.employeeId) ?? [];
      list.push(leave);
      leavesByEmployee.set(leave.employeeId, list);
    }

    const rows: Prisma.PayrollCreateManyInput[] = targets.map((employee) => {
      const invalidDays = countInvalidLeaveDays(
        leavesByEmployee.get(employee.id) ?? [],
        periodStart,
        periodEnd,
      );
      return {
        employeeId: employee.id,
        baseSalary: employee.baseSalary,
        bonuses: 0,
        deductions: calculateDeduction(employee.baseSalary, invalidDays),
        payPeriodStart: periodStart,
        payPeriodEnd: periodEnd,
        status: PayrollStatus.PENDING,
      };
    });

    const payrolls = await this.prisma.runAsActor(actor, async (tx) => {
      await tx.payroll.createMany({ data: rows });
      return tx.payroll.findMany({
        where: {
          employeeId: { in: targetIds },
          payPeriodStart: periodStart,
          payPeriodEnd: periodEnd,
        },
        select: PAYROLL_SELECT,
        orderBy: { id: 'asc' },
      });
    });

    return { ...base, created: payrolls.length, payrolls };
  }

  async findAll(
    user: AuthenticatedUser,
    query: ListPayrollsQueryDto,
  ): Promise<Paginated<PayrollView>> {
    const where: Prisma.PayrollWhereInput = {
      employeeId: this.hasFullAccess(user) ? query.employeeId : user.id,
      status: query.status,
    };

    const [items, total] = await Promise.all([
      this.prisma.payroll.findMany({
        where,
        select: PAYROLL_SELECT,
        orderBy: { id: 'desc' },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.payroll.count({ where }),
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

  async findOne(user: AuthenticatedUser, id: number): Promise<PayrollView> {
    const payroll = await this.prisma.payroll.findUnique({
      where: { id },
      select: PAYROLL_SELECT,
    });

    if (!payroll) {
      throw new NotFoundException(NOT_FOUND_MESSAGE);
    }

    if (!this.hasFullAccess(user) && payroll.employee.id !== user.id) {
      throw new ForbiddenException(
        'Bạn chỉ được xem phiếu lương của chính mình',
      );
    }

    return payroll;
  }

  markPaid(id: number, actor: ActorContext): Promise<PayrollView> {
    return this.prisma.runAsActor(actor, async (tx) => {
      const result = await tx.payroll.updateMany({
        where: { id, status: PayrollStatus.PENDING },
        data: { status: PayrollStatus.PAID },
      });

      if (result.count === 0) {
        const exists = await tx.payroll.findUnique({
          where: { id },
          select: { id: true },
        });
        if (!exists) {
          throw new NotFoundException(NOT_FOUND_MESSAGE);
        }
        throw new ConflictException('Phiếu lương này đã được thanh toán');
      }

      return tx.payroll.findUniqueOrThrow({
        where: { id },
        select: PAYROLL_SELECT,
      });
    });
  }

  private hasFullAccess(user: AuthenticatedUser): boolean {
    return FULL_ACCESS_ROLES.includes(user.role);
  }
}
