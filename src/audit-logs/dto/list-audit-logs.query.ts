import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Min } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

export const AUDIT_TABLES = ['employees', 'payrolls'] as const;
export const AUDIT_ACTIONS = ['INSERT', 'UPDATE', 'DELETE'] as const;

export class ListAuditLogsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(AUDIT_TABLES, {
    message: `tableName phải là một trong: ${AUDIT_TABLES.join(', ')}`,
  })
  tableName?: (typeof AUDIT_TABLES)[number];

  @IsOptional()
  @IsIn(AUDIT_ACTIONS, {
    message: `action phải là một trong: ${AUDIT_ACTIONS.join(', ')}`,
  })
  action?: (typeof AUDIT_ACTIONS)[number];

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  actorId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  recordId?: number;
}
