import { Injectable } from '@nestjs/common';
import { Paginated } from '../common/interfaces/paginated.interface';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ListAuditLogsQueryDto } from './dto/list-audit-logs.query';

export interface AuditLogView {
  id: string;
  actorId: number | null;
  action: string;
  tableName: string;
  recordId: number;
  oldValue: Prisma.JsonValue;
  newValue: Prisma.JsonValue;
  ipAddress: string | null;
  timestamp: Date;
}

@Injectable()
export class AuditLogsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(
    query: ListAuditLogsQueryDto,
  ): Promise<Paginated<AuditLogView>> {
    const where: Prisma.AuditLogWhereInput = {
      tableName: query.tableName,
      action: query.action,
      actorId: query.actorId,
      recordId: query.recordId,
    };

    const [rows, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { id: 'desc' },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      items: rows.map((row) => ({ ...row, id: row.id.toString() })),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }
}
