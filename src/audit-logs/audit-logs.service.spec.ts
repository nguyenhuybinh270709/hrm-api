import { Test } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogsService } from './audit-logs.service';

interface PrismaMock {
  auditLog: { findMany: jest.Mock; count: jest.Mock };
}

describe('AuditLogsService', () => {
  let service: AuditLogsService;
  let prisma: PrismaMock;

  beforeEach(async () => {
    prisma = { auditLog: { findMany: jest.fn(), count: jest.fn() } };
    const moduleRef = await Test.createTestingModule({
      providers: [
        AuditLogsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();
    service = moduleRef.get(AuditLogsService);
  });

  it('chuyển id BigInt thành chuỗi để JSON hóa được', async () => {
    prisma.auditLog.findMany.mockResolvedValue([
      { id: BigInt(42), actorId: 1, action: 'UPDATE', tableName: 'employees' },
    ]);
    prisma.auditLog.count.mockResolvedValue(1);

    const result = await service.findAll({ page: 1, limit: 10 });

    expect(result.items[0].id).toBe('42');
    expect(() => JSON.stringify(result)).not.toThrow();
  });

  it('truyền bộ lọc, sắp xếp mới nhất trước và phân trang', async () => {
    prisma.auditLog.findMany.mockResolvedValue([]);
    prisma.auditLog.count.mockResolvedValue(21);

    const result = await service.findAll({
      page: 2,
      limit: 10,
      tableName: 'payrolls',
      action: 'INSERT',
      actorId: 2,
      recordId: 9,
    });

    expect(prisma.auditLog.findMany).toHaveBeenCalledWith({
      where: {
        tableName: 'payrolls',
        action: 'INSERT',
        actorId: 2,
        recordId: 9,
      },
      orderBy: { id: 'desc' },
      skip: 10,
      take: 10,
    });
    expect(result.meta).toEqual({
      page: 2,
      limit: 10,
      total: 21,
      totalPages: 3,
    });
  });
});
