import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Role } from '../common/enums/role.enum';
import { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import { PrismaService } from '../prisma/prisma.service';
import { CreateLeaveRequestDto } from './dto/create-leave-request.dto';
import { LeaveStatus, LeaveType } from './leave.constants';
import { LeaveRequestsService } from './leave-requests.service';

interface LeaveRequestMock {
  findFirst: jest.Mock;
  findUnique: jest.Mock;
  findUniqueOrThrow: jest.Mock;
  findMany: jest.Mock;
  count: jest.Mock;
  create: jest.Mock;
  updateMany: jest.Mock;
}

interface PrismaMock {
  leaveRequest: LeaveRequestMock;
}

function createPrismaMock(): PrismaMock {
  return {
    leaveRequest: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
      updateMany: jest.fn(),
    },
  };
}

function user(id: number, role: Role): AuthenticatedUser {
  return { id, email: `user${id}@hrm.local`, role };
}

const employee = user(4, Role.USER);
const manager = user(3, Role.MANAGER);
const otherManager = user(7, Role.MANAGER);
const hr = user(2, Role.HR_MANAGER);
const admin = user(1, Role.ADMIN);

function storedLeave(
  status: string,
  managerId: number | null,
  employeeId = employee.id,
): {
  id: number;
  status: string;
  employeeId: number;
  employee: { managerId: number | null };
} {
  return { id: 10, status, employeeId, employee: { managerId } };
}

describe('LeaveRequestsService', () => {
  let service: LeaveRequestsService;
  let prisma: PrismaMock;

  beforeEach(async () => {
    prisma = createPrismaMock();

    const moduleRef = await Test.createTestingModule({
      providers: [
        LeaveRequestsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = moduleRef.get(LeaveRequestsService);
  });

  describe('create', () => {
    const dto: CreateLeaveRequestDto = {
      startDate: '2026-12-21',
      endDate: '2026-12-23',
      type: LeaveType.VACATION,
      reason: 'Nghỉ lễ',
    };

    it('từ chối khi ngày kết thúc trước ngày bắt đầu', async () => {
      await expect(
        service.create(employee, {
          ...dto,
          startDate: '2026-12-23',
          endDate: '2026-12-21',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(prisma.leaveRequest.create).not.toHaveBeenCalled();
    });

    it('từ chối khi trùng với đơn chưa bị từ chối', async () => {
      prisma.leaveRequest.findFirst.mockResolvedValue({ id: 99 });

      await expect(service.create(employee, dto)).rejects.toBeInstanceOf(
        ConflictException,
      );

      expect(prisma.leaveRequest.create).not.toHaveBeenCalled();
    });

    it('chỉ so trùng với đơn không ở trạng thái REJECTED', async () => {
      prisma.leaveRequest.findFirst.mockResolvedValue(null);
      prisma.leaveRequest.create.mockResolvedValue({ id: 1 });

      await service.create(employee, dto);

      expect(prisma.leaveRequest.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            employeeId: employee.id,
            status: { not: LeaveStatus.REJECTED },
            startDate: { lte: new Date('2026-12-23T00:00:00.000Z') },
            endDate: { gte: new Date('2026-12-21T00:00:00.000Z') },
          },
        }),
      );
    });

    it('tạo đơn PENDING cho đúng người nộp, ngày ở dạng UTC', async () => {
      prisma.leaveRequest.findFirst.mockResolvedValue(null);
      prisma.leaveRequest.create.mockResolvedValue({ id: 1 });

      await service.create(employee, dto);

      expect(prisma.leaveRequest.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: {
            employeeId: employee.id,
            startDate: new Date('2026-12-21T00:00:00.000Z'),
            endDate: new Date('2026-12-23T00:00:00.000Z'),
            type: LeaveType.VACATION,
            reason: 'Nghỉ lễ',
            status: LeaveStatus.PENDING,
          },
        }),
      );
    });

    it('cho phép đơn một ngày (start = end)', async () => {
      prisma.leaveRequest.findFirst.mockResolvedValue(null);
      prisma.leaveRequest.create.mockResolvedValue({ id: 1 });

      await expect(
        service.create(employee, {
          ...dto,
          startDate: '2026-12-21',
          endDate: '2026-12-21',
        }),
      ).resolves.toEqual({ id: 1 });
    });
  });

  describe('findAll', () => {
    const query = { page: 2, limit: 5 };

    beforeEach(() => {
      prisma.leaveRequest.findMany.mockResolvedValue([]);
      prisma.leaveRequest.count.mockResolvedValue(11);
    });

    it('USER chỉ thấy đơn của chính mình', async () => {
      await service.findAll(employee, query);

      expect(prisma.leaveRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { employeeId: employee.id } }),
      );
    });

    it('MANAGER thấy đơn của mình và của cấp dưới trực tiếp', async () => {
      await service.findAll(manager, query);

      expect(prisma.leaveRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            OR: [
              { employeeId: manager.id },
              { employee: { managerId: manager.id } },
            ],
          },
        }),
      );
    });

    it.each([hr, admin])('$role thấy toàn bộ đơn', async (viewer) => {
      await service.findAll(viewer, query);

      expect(prisma.leaveRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: {} }),
      );
    });

    it('tính phân trang và truyền bộ lọc trạng thái', async () => {
      const result = await service.findAll(hr, {
        ...query,
        status: LeaveStatus.PENDING,
      });

      expect(prisma.leaveRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { status: LeaveStatus.PENDING },
          skip: 5,
          take: 5,
        }),
      );
      expect(result.meta).toEqual({
        page: 2,
        limit: 5,
        total: 11,
        totalPages: 3,
      });
    });
  });

  describe('approveByManager', () => {
    beforeEach(() => {
      prisma.leaveRequest.updateMany.mockResolvedValue({ count: 1 });
      prisma.leaveRequest.findUniqueOrThrow.mockResolvedValue({ id: 10 });
    });

    it('trả 404 khi không có đơn', async () => {
      prisma.leaveRequest.findUnique.mockResolvedValue(null);

      await expect(
        service.approveByManager(10, manager),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('từ chối quản lý không phải quản lý trực tiếp', async () => {
      prisma.leaveRequest.findUnique.mockResolvedValue(
        storedLeave(LeaveStatus.PENDING, manager.id),
      );

      await expect(
        service.approveByManager(10, otherManager),
      ).rejects.toBeInstanceOf(ForbiddenException);

      expect(prisma.leaveRequest.updateMany).not.toHaveBeenCalled();
    });

    it('từ chối khi quản lý tự duyệt đơn của chính mình', async () => {
      prisma.leaveRequest.findUnique.mockResolvedValue(
        storedLeave(LeaveStatus.PENDING, manager.id, manager.id),
      );

      await expect(
        service.approveByManager(10, manager),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it.each([
      LeaveStatus.APPROVED_BY_MANAGER,
      LeaveStatus.APPROVED_BY_HR,
      LeaveStatus.REJECTED,
    ])('từ chối khi đơn đang ở trạng thái %s', async (status) => {
      prisma.leaveRequest.findUnique.mockResolvedValue(
        storedLeave(status, manager.id),
      );

      await expect(
        service.approveByManager(10, manager),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('chuyển PENDING sang APPROVED_BY_MANAGER và ghi người duyệt', async () => {
      prisma.leaveRequest.findUnique.mockResolvedValue(
        storedLeave(LeaveStatus.PENDING, manager.id),
      );

      await service.approveByManager(10, manager);

      expect(prisma.leaveRequest.updateMany).toHaveBeenCalledWith({
        where: { id: 10, status: LeaveStatus.PENDING },
        data: {
          status: LeaveStatus.APPROVED_BY_MANAGER,
          approvedByManagerId: manager.id,
        },
      });
    });

    it('báo xung đột khi đơn vừa bị người khác xử lý (đua nhau)', async () => {
      prisma.leaveRequest.findUnique.mockResolvedValue(
        storedLeave(LeaveStatus.PENDING, manager.id),
      );
      prisma.leaveRequest.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        service.approveByManager(10, manager),
      ).rejects.toBeInstanceOf(ConflictException);

      expect(prisma.leaveRequest.findUniqueOrThrow).not.toHaveBeenCalled();
    });
  });

  describe('approveByHr', () => {
    beforeEach(() => {
      prisma.leaveRequest.updateMany.mockResolvedValue({ count: 1 });
      prisma.leaveRequest.findUniqueOrThrow.mockResolvedValue({ id: 10 });
    });

    it('từ chối HR tự duyệt đơn của chính mình', async () => {
      prisma.leaveRequest.findUnique.mockResolvedValue(
        storedLeave(LeaveStatus.PENDING, null, hr.id),
      );

      await expect(service.approveByHr(10, hr)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });

    it('từ chối đơn PENDING khi nhân viên còn quản lý trực tiếp', async () => {
      prisma.leaveRequest.findUnique.mockResolvedValue(
        storedLeave(LeaveStatus.PENDING, manager.id),
      );

      await expect(service.approveByHr(10, hr)).rejects.toThrow(
        'Đơn cần được quản lý trực tiếp duyệt trước khi HR duyệt',
      );

      expect(prisma.leaveRequest.updateMany).not.toHaveBeenCalled();
    });

    it.each([LeaveStatus.APPROVED_BY_HR, LeaveStatus.REJECTED])(
      'từ chối khi đơn đã ở trạng thái %s',
      async (status) => {
        prisma.leaveRequest.findUnique.mockResolvedValue(
          storedLeave(status, manager.id),
        );

        await expect(service.approveByHr(10, hr)).rejects.toBeInstanceOf(
          ConflictException,
        );
      },
    );

    it('duyệt đơn APPROVED_BY_MANAGER thành APPROVED_BY_HR', async () => {
      prisma.leaveRequest.findUnique.mockResolvedValue(
        storedLeave(LeaveStatus.APPROVED_BY_MANAGER, manager.id),
      );

      await service.approveByHr(10, hr);

      expect(prisma.leaveRequest.updateMany).toHaveBeenCalledWith({
        where: { id: 10, status: LeaveStatus.APPROVED_BY_MANAGER },
        data: { status: LeaveStatus.APPROVED_BY_HR, approvedByHrId: hr.id },
      });
    });

    it('duyệt thẳng đơn PENDING của nhân viên không có quản lý', async () => {
      prisma.leaveRequest.findUnique.mockResolvedValue(
        storedLeave(LeaveStatus.PENDING, null),
      );

      await service.approveByHr(10, hr);

      expect(prisma.leaveRequest.updateMany).toHaveBeenCalledWith({
        where: { id: 10, status: LeaveStatus.PENDING },
        data: { status: LeaveStatus.APPROVED_BY_HR, approvedByHrId: hr.id },
      });
    });

    it('duyệt được đơn APPROVED_BY_MANAGER dù quản lý đã nghỉ việc', async () => {
      prisma.leaveRequest.findUnique.mockResolvedValue(
        storedLeave(LeaveStatus.APPROVED_BY_MANAGER, null),
      );

      await expect(service.approveByHr(10, hr)).resolves.toEqual({ id: 10 });
    });
  });

  describe('reject', () => {
    beforeEach(() => {
      prisma.leaveRequest.updateMany.mockResolvedValue({ count: 1 });
      prisma.leaveRequest.findUniqueOrThrow.mockResolvedValue({ id: 10 });
    });

    it('từ chối chính người nộp đơn tự xử lý đơn của mình', async () => {
      prisma.leaveRequest.findUnique.mockResolvedValue(
        storedLeave(LeaveStatus.PENDING, manager.id, manager.id),
      );

      await expect(service.reject(10, manager)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });

    it('MANAGER từ chối đơn PENDING của cấp dưới trực tiếp', async () => {
      prisma.leaveRequest.findUnique.mockResolvedValue(
        storedLeave(LeaveStatus.PENDING, manager.id),
      );

      await service.reject(10, manager);

      expect(prisma.leaveRequest.updateMany).toHaveBeenCalledWith({
        where: { id: 10, status: LeaveStatus.PENDING },
        data: { status: LeaveStatus.REJECTED },
      });
    });

    it('MANAGER không từ chối được đơn của người không thuộc mình', async () => {
      prisma.leaveRequest.findUnique.mockResolvedValue(
        storedLeave(LeaveStatus.PENDING, manager.id),
      );

      await expect(service.reject(10, otherManager)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });

    it('MANAGER không từ chối được đơn đã qua cấp 1', async () => {
      prisma.leaveRequest.findUnique.mockResolvedValue(
        storedLeave(LeaveStatus.APPROVED_BY_MANAGER, manager.id),
      );

      await expect(service.reject(10, manager)).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it('HR từ chối được đơn APPROVED_BY_MANAGER', async () => {
      prisma.leaveRequest.findUnique.mockResolvedValue(
        storedLeave(LeaveStatus.APPROVED_BY_MANAGER, manager.id),
      );

      await service.reject(10, hr);

      expect(prisma.leaveRequest.updateMany).toHaveBeenCalledWith({
        where: { id: 10, status: LeaveStatus.APPROVED_BY_MANAGER },
        data: { status: LeaveStatus.REJECTED },
      });
    });

    it('HR không từ chối được đơn PENDING khi nhân viên còn quản lý', async () => {
      prisma.leaveRequest.findUnique.mockResolvedValue(
        storedLeave(LeaveStatus.PENDING, manager.id),
      );

      await expect(service.reject(10, hr)).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it('HR từ chối được đơn PENDING của nhân viên không có quản lý', async () => {
      prisma.leaveRequest.findUnique.mockResolvedValue(
        storedLeave(LeaveStatus.PENDING, null),
      );

      await expect(service.reject(10, hr)).resolves.toEqual({ id: 10 });
    });

    it('không cho đơn đã duyệt cuối được từ chối', async () => {
      prisma.leaveRequest.findUnique.mockResolvedValue(
        storedLeave(LeaveStatus.APPROVED_BY_HR, null),
      );

      await expect(service.reject(10, hr)).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it('từ chối vai trò không có quyền xử lý đơn', async () => {
      prisma.leaveRequest.findUnique.mockResolvedValue(
        storedLeave(LeaveStatus.PENDING, manager.id),
      );

      await expect(service.reject(10, admin)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });
  });
});
