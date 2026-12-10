import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { Paginated } from '../common/interfaces/paginated.interface';
import { AuditLogsService, AuditLogView } from './audit-logs.service';
import { ListAuditLogsQueryDto } from './dto/list-audit-logs.query';

@ApiTags('Audit logs')
@ApiBearerAuth()
@Roles(Role.ADMIN)
@Controller('audit-logs')
export class AuditLogsController {
  constructor(private readonly auditLogsService: AuditLogsService) {}

  @ApiOperation({
    summary: 'Xem nhật ký thay đổi dữ liệu nhạy cảm, mới nhất trước (ADMIN)',
  })
  @Get()
  findAll(
    @Query() query: ListAuditLogsQueryDto,
  ): Promise<Paginated<AuditLogView>> {
    return this.auditLogsService.findAll(query);
  }
}
