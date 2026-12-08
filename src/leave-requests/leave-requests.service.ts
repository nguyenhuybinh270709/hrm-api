import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Role } from '../common/enums/role.enum';
import { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import { Paginated } from '../common/interfaces/paginated.interface';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateLeaveRequestDto } from './dto/create-leave-request.dto';
import { ListLeaveRequestsQueryDto } from './dto/list-leave-requests.query';
import { LEAVE_REQUEST_SELECT, LeaveRequestView } from './leave-request.select';
import { LeaveStatus } from './leave.constants';

const NOT_FOUND_MESSAGE = 'Không tìm thấy đơn nghỉ phép có ID được yêu cầu';
const ALREADY_PROCESSED = 'Đơn nghỉ phép không còn ở trạng thái có thể xử lý';

function toUtcDate(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

@Injectable()
export class LeaveRequestsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    user: AuthenticatedUser,
    dto: CreateLeaveRequestDto,
  ): Promise<LeaveRequestView> {
    const startDate = toUtcDate(dto.startDate);
    const endDate = toUtcDate(dto.endDate);

    if (endDate.getTime() < startDate.getTime()) {
      throw new BadRequestException(
        'Ngày kết thúc không được trước ngày bắt đầu',
      );
    }

    const overlapping = await this.prisma.leaveRequest.findFirst({
      where: {
        employeeId: user.id,
        status: { not: LeaveStatus.REJECTED },
        startDate: { lte: endDate },
        endDate: { gte: startDate },
      },
      select: { id: true },
    });

    if (overlapping) {
      throw new ConflictException(
        'Khoảng ngày nghỉ bị trùng với một đơn nghỉ phép khác của bạn',
      );
    }

    return this.prisma.leaveRequest.create({
      data: {
        employeeId: user.id,
        startDate,
        endDate,
        type: dto.type,
        reason: dto.reason,
        status: LeaveStatus.PENDING,
      },
      select: LEAVE_REQUEST_SELECT,
    });
  }

  async findAll(
    user: AuthenticatedUser,
    query: ListLeaveRequestsQueryDto,
  ): Promise<Paginated<LeaveRequestView>> {
    const where: Prisma.LeaveRequestWhereInput = {
      ...this.visibilityFilter(user),
      status: query.status,
    };

    const [items, total] = await Promise.all([
      this.prisma.leaveRequest.findMany({
        where,
        select: LEAVE_REQUEST_SELECT,
        orderBy: { id: 'desc' },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.leaveRequest.count({ where }),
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

  async approveByManager(
    id: number,
    actor: AuthenticatedUser,
  ): Promise<LeaveRequestView> {
    const leave = await this.findForTransition(id);

    if (
      leave.employeeId === actor.id ||
      leave.employee.managerId !== actor.id
    ) {
      throw new ForbiddenException(
        'Bạn không phải quản lý trực tiếp của nhân viên này',
      );
    }

    if (leave.status !== LeaveStatus.PENDING) {
      throw new ConflictException(ALREADY_PROCESSED);
    }

    return this.transition(id, LeaveStatus.PENDING, {
      status: LeaveStatus.APPROVED_BY_MANAGER,
      approvedByManagerId: actor.id,
    });
  }

  async approveByHr(
    id: number,
    actor: AuthenticatedUser,
  ): Promise<LeaveRequestView> {
    const leave = await this.findForTransition(id);

    if (leave.employeeId === actor.id) {
      throw new ForbiddenException(
        'Bạn không thể tự duyệt đơn nghỉ phép của chính mình',
      );
    }

    const hasManager = leave.employee.managerId !== null;
    const readyForHr =
      leave.status === LeaveStatus.APPROVED_BY_MANAGER ||
      (leave.status === LeaveStatus.PENDING && !hasManager);

    if (!readyForHr) {
      throw new ConflictException(
        leave.status === LeaveStatus.PENDING
          ? 'Đơn cần được quản lý trực tiếp duyệt trước khi HR duyệt'
          : ALREADY_PROCESSED,
      );
    }

    return this.transition(id, leave.status, {
      status: LeaveStatus.APPROVED_BY_HR,
      approvedByHrId: actor.id,
    });
  }

  async reject(
    id: number,
    actor: AuthenticatedUser,
  ): Promise<LeaveRequestView> {
    const leave = await this.findForTransition(id);

    if (leave.employeeId === actor.id) {
      throw new ForbiddenException(
        'Bạn không thể tự xử lý đơn nghỉ phép của chính mình',
      );
    }

    const rejectableFrom: string[] = this.rejectableStatuses(leave, actor);

    if (!rejectableFrom.includes(leave.status)) {
      throw new ConflictException(ALREADY_PROCESSED);
    }

    return this.transition(id, leave.status, { status: LeaveStatus.REJECTED });
  }

  private rejectableStatuses(
    leave: { employee: { managerId: number | null } },
    actor: AuthenticatedUser,
  ): LeaveStatus[] {
    if (actor.role === Role.MANAGER) {
      if (leave.employee.managerId !== actor.id) {
        throw new ForbiddenException(
          'Bạn không phải quản lý trực tiếp của nhân viên này',
        );
      }
      return [LeaveStatus.PENDING];
    }

    if (actor.role === Role.HR_MANAGER) {
      return leave.employee.managerId === null
        ? [LeaveStatus.PENDING, LeaveStatus.APPROVED_BY_MANAGER]
        : [LeaveStatus.APPROVED_BY_MANAGER];
    }

    throw new ForbiddenException('Bạn không có quyền từ chối đơn nghỉ phép');
  }

  private visibilityFilter(
    user: AuthenticatedUser,
  ): Prisma.LeaveRequestWhereInput {
    if (user.role === Role.USER) {
      return { employeeId: user.id };
    }

    if (user.role === Role.MANAGER) {
      return {
        OR: [{ employeeId: user.id }, { employee: { managerId: user.id } }],
      };
    }

    return {};
  }

  private async findForTransition(id: number): Promise<{
    id: number;
    status: string;
    employeeId: number;
    employee: { managerId: number | null };
  }> {
    const leave = await this.prisma.leaveRequest.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        employeeId: true,
        employee: { select: { managerId: true } },
      },
    });

    if (!leave) {
      throw new NotFoundException(NOT_FOUND_MESSAGE);
    }

    return leave;
  }

  private async transition(
    id: number,
    from: string,
    data: Prisma.LeaveRequestUncheckedUpdateManyInput,
  ): Promise<LeaveRequestView> {
    const result = await this.prisma.leaveRequest.updateMany({
      where: { id, status: from },
      data,
    });

    if (result.count === 0) {
      throw new ConflictException(
        'Đơn nghỉ phép vừa được xử lý bởi người khác, vui lòng tải lại',
      );
    }

    return this.prisma.leaveRequest.findUniqueOrThrow({
      where: { id },
      select: LEAVE_REQUEST_SELECT,
    });
  }
}
