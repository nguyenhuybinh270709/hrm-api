import { Controller, Get, Query } from '@nestjs/common';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { Paginated } from '../common/interfaces/paginated.interface';
import { AuditLogsService, AuditLogView } from './audit-logs.service';
import { ListAuditLogsQueryDto } from './dto/list-audit-logs.query';

@Roles(Role.ADMIN)
@Controller('audit-logs')
export class AuditLogsController {
  constructor(private readonly auditLogsService: AuditLogsService) {}

  @Get()
  findAll(
    @Query() query: ListAuditLogsQueryDto,
  ): Promise<Paginated<AuditLogView>> {
    return this.auditLogsService.findAll(query);
  }
}
