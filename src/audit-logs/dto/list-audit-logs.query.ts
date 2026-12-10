import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Min } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

export const AUDIT_TABLES = ['employees', 'payrolls'] as const;
export const AUDIT_ACTIONS = ['INSERT', 'UPDATE', 'DELETE'] as const;

export class ListAuditLogsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    description: 'Lọc theo bảng bị thay đổi',
    enum: AUDIT_TABLES,
    example: 'payrolls',
  })
  @IsOptional()
  @IsIn(AUDIT_TABLES, {
    message: `tableName phải là một trong: ${AUDIT_TABLES.join(', ')}`,
  })
  tableName?: (typeof AUDIT_TABLES)[number];

  @ApiPropertyOptional({
    description: 'Lọc theo hành động',
    enum: AUDIT_ACTIONS,
    example: 'UPDATE',
  })
  @IsOptional()
  @IsIn(AUDIT_ACTIONS, {
    message: `action phải là một trong: ${AUDIT_ACTIONS.join(', ')}`,
  })
  action?: (typeof AUDIT_ACTIONS)[number];

  @ApiPropertyOptional({
    description: 'Lọc theo ID nhân viên thực hiện thay đổi',
    example: 2,
    minimum: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  actorId?: number;

  @ApiPropertyOptional({
    description: 'Lọc theo ID bản ghi bị thay đổi',
    example: 37,
    minimum: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  recordId?: number;
}
