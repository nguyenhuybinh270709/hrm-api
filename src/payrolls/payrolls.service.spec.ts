import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Role } from '../common/enums/role.enum';
import { ActorContext } from '../common/interfaces/actor-context.interface';
import { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import { Prisma } from '../generated/prisma/client';
import { LeaveStatus } from '../leave-requests/leave.constants';
import { PrismaService } from '../prisma/prisma.service';
import { PayrollStatus } from './payroll.constants';
import { PayrollsService } from './payrolls.service';

interface PrismaMock {
  employee: { findMany: jest.Mock };
  leaveRequest: { findMany: jest.Mock };
  payroll: {
    findMany: jest.Mock;
    findUnique: jest.Mock;
    findUniqueOrThrow: jest.Mock;
    count: jest.Mock;
    createMany: jest.Mock;
    updateMany: jest.Mock;
  };
  runAsActor: jest.Mock;
}

function createPrismaMock(): PrismaMock {
  const mock: PrismaMock = {
    employee: { findMany: jest.fn() },
    leaveRequest: { findMany: jest.fn() },
    payroll: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      count: jest.fn(),
      createMany: jest.fn(),
      updateMany: jest.fn(),
    },
    runAsActor: jest.fn(),
  };
  mock.runAsActor.mockImplementation(
    (_actor: unknown, work: (tx: PrismaMock) => Promise<unknown>) => work(mock),
  );
  return mock;
}

function user(id: number, role: Role): AuthenticatedUser {
  return { id, email: `user${id}@hrm.local`, role };
}

function actorOf(id: number, role: Role): ActorContext {
  return { userId: id, role, ip: '127.0.0.1' };
}

const hr = actorOf(2, Role.HR_MANAGER);
const dec = (value: number): Prisma.Decimal => new Prisma.Decimal(value);

function d(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

describe('PayrollsService', () => {
  let service: PayrollsService;
  let prisma: PrismaMock;

  beforeEach(async () => {
    prisma = createPrismaMock();
    const moduleRef = await Test.createTestingModule({
      providers: [
        PayrollsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();
    service = moduleRef.get(PayrollsService);
  });

  describe('process', () => {
    const dto = { payPeriodStart: '2026-12-01', payPeriodEnd: '2026-12-31' };

    beforeEach(() => {
      prisma.payroll.createMany.mockResolvedValue({ count: 0 });
      prisma.leaveRequest.findMany.mockResolvedValue([]);
    });

    it('từ chối khi kỳ lương kết thúc trước ngày bắt đầu', async () => {
      await expect(
        service.process(
          { payPeriodStart: '2026-12-31', payPeriodEnd: '2026-12-01' },
          hr,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(prisma.employee.findMany).not.toHaveBeenCalled();
    });

    it('chỉ lấy nhân viên ACTIVE', async () => {
      prisma.employee.findMany.mockResolvedValue([]);
      prisma.payroll.findMany.mockResolvedValue([]);

      await service.process(dto, hr);

      expect(prisma.employee.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { status: 'ACTIVE' } }),
      );
    });

    it('bỏ qua nhân viên chưa có lương cơ bản và báo số lượng', async () => {
      prisma.employee.findMany.mockResolvedValue([
        { id: 1, baseSalary: null },
        { id: 2, baseSalary: dec(0) },
      ]);
      prisma.payroll.findMany.mockResolvedValue([]);

      const result = await service.process(dto, hr);

      expect(result).toMatchObject({
        created: 0,
        skippedNoSalary: 2,
        skippedExisting: 0,
        payrolls: [],
      });
      expect(prisma.runAsActor).not.toHaveBeenCalled();
    });

    it('bỏ qua nhân viên đã có phiếu lương trùng kỳ (chạy lại không tạo trùng)', async () => {
      prisma.employee.findMany.mockResolvedValue([
        { id: 1, baseSalary: dec(2200) },
      ]);
      prisma.payroll.findMany.mockResolvedValueOnce([{ employeeId: 1 }]);

      const result = await service.process(dto, hr);

      expect(result.skippedExisting).toBe(1);
      expect(result.created).toBe(0);
      expect(prisma.payroll.createMany).not.toHaveBeenCalled();
    });

    it('tạo phiếu PENDING, bonuses = 0, khấu trừ theo ngày nghỉ không hợp lệ', async () => {
      prisma.employee.findMany.mockResolvedValue([
        { id: 1, baseSalary: dec(2200) },
        { id: 2, baseSalary: dec(3300) },
      ]);
      prisma.payroll.findMany
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ id: 10 }, { id: 11 }]);
      prisma.leaveRequest.findMany.mockResolvedValue([
        {
          employeeId: 1,
          startDate: d('2026-12-07'),
          endDate: d('2026-12-09'),
          status: LeaveStatus.PENDING,
        },
      ]);

      const result = await service.process(dto, hr);

      expect(prisma.payroll.createMany).toHaveBeenCalledWith({
        data: [
          {
            employeeId: 1,
            baseSalary: dec(2200),
            bonuses: 0,
            deductions: dec(300),
            payPeriodStart: d('2026-12-01'),
            payPeriodEnd: d('2026-12-31'),
            status: PayrollStatus.PENDING,
          },
          {
            employeeId: 2,
            baseSalary: dec(3300),
            bonuses: 0,
            deductions: dec(0),
            payPeriodStart: d('2026-12-01'),
            payPeriodEnd: d('2026-12-31'),
            status: PayrollStatus.PENDING,
          },
        ],
      });
      expect(result.created).toBe(2);
    });

    it('chạy việc ghi trong runAsActor để trigger audit biết người thực hiện', async () => {
      prisma.employee.findMany.mockResolvedValue([
        { id: 1, baseSalary: dec(2200) },
      ]);
      prisma.payroll.findMany
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ id: 10 }]);

      await service.process(dto, hr);

      expect(prisma.runAsActor).toHaveBeenCalledWith(hr, expect.any(Function));
    });
  });

  describe('findAll', () => {
    const query = { page: 1, limit: 10 };

    beforeEach(() => {
      prisma.payroll.findMany.mockResolvedValue([]);
      prisma.payroll.count.mockResolvedValue(0);
    });

    it.each([Role.USER, Role.MANAGER])(
      '%s chỉ thấy phiếu lương của chính mình, kể cả khi truyền employeeId khác',
      async (role) => {
        await service.findAll(user(4, role), { ...query, employeeId: 99 });

        expect(prisma.payroll.findMany).toHaveBeenCalledWith(
          expect.objectContaining({
            where: { employeeId: 4, status: undefined },
          }),
        );
      },
    );

    it.each([Role.HR_MANAGER, Role.ADMIN])(
      '%s thấy toàn bộ và có thể lọc theo employeeId',
      async (role) => {
        await service.findAll(user(2, role), { ...query, employeeId: 7 });

        expect(prisma.payroll.findMany).toHaveBeenCalledWith(
          expect.objectContaining({
            where: { employeeId: 7, status: undefined },
          }),
        );
      },
    );

    it('tính phân trang', async () => {
      prisma.payroll.count.mockResolvedValue(25);

      const result = await service.findAll(user(2, Role.ADMIN), {
        page: 3,
        limit: 10,
      });

      expect(result.meta).toEqual({
        page: 3,
        limit: 10,
        total: 25,
        totalPages: 3,
      });
      expect(prisma.payroll.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ skip: 20, take: 10 }),
      );
    });
  });

  describe('findOne', () => {
    it('404 khi không có phiếu', async () => {
      prisma.payroll.findUnique.mockResolvedValue(null);

      await expect(
        service.findOne(user(4, Role.USER), 1),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('403 khi nhân viên xem phiếu của người khác', async () => {
      prisma.payroll.findUnique.mockResolvedValue({
        id: 1,
        employee: { id: 9 },
      });

      await expect(
        service.findOne(user(4, Role.USER), 1),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('cho nhân viên xem phiếu của chính mình', async () => {
      const payroll = { id: 1, employee: { id: 4 } };
      prisma.payroll.findUnique.mockResolvedValue(payroll);

      await expect(service.findOne(user(4, Role.USER), 1)).resolves.toBe(
        payroll,
      );
    });

    it.each([Role.HR_MANAGER, Role.ADMIN])(
      '%s xem được phiếu của bất kỳ ai',
      async (role) => {
        const payroll = { id: 1, employee: { id: 9 } };
        prisma.payroll.findUnique.mockResolvedValue(payroll);

        await expect(service.findOne(user(2, role), 1)).resolves.toBe(payroll);
      },
    );
  });

  describe('markPaid', () => {
    it('chuyển PENDING sang PAID bằng điều kiện trạng thái trong câu update', async () => {
      prisma.payroll.updateMany.mockResolvedValue({ count: 1 });
      prisma.payroll.findUniqueOrThrow.mockResolvedValue({ id: 5 });

      await expect(service.markPaid(5, hr)).resolves.toEqual({ id: 5 });

      expect(prisma.payroll.updateMany).toHaveBeenCalledWith({
        where: { id: 5, status: PayrollStatus.PENDING },
        data: { status: PayrollStatus.PAID },
      });
      expect(prisma.runAsActor).toHaveBeenCalledWith(hr, expect.any(Function));
    });

    it('404 khi phiếu không tồn tại', async () => {
      prisma.payroll.updateMany.mockResolvedValue({ count: 0 });
      prisma.payroll.findUnique.mockResolvedValue(null);

      await expect(service.markPaid(5, hr)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('409 khi phiếu đã thanh toán', async () => {
      prisma.payroll.updateMany.mockResolvedValue({ count: 0 });
      prisma.payroll.findUnique.mockResolvedValue({ id: 5 });

      await expect(service.markPaid(5, hr)).rejects.toBeInstanceOf(
        ConflictException,
      );
    });
  });
});
