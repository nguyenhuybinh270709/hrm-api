import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Min } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import { PayrollStatus } from '../payroll.constants';

export class ListPayrollsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    description:
      'Lọc theo ID nhân viên (chỉ có tác dụng với HR_MANAGER và ADMIN)',
    example: 4,
    minimum: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  employeeId?: number;

  @ApiPropertyOptional({
    description: 'Lọc theo trạng thái phiếu lương',
    enum: Object.values(PayrollStatus),
    example: PayrollStatus.PENDING,
  })
  @IsOptional()
  @IsIn(Object.values(PayrollStatus), {
    message: `status phải là một trong: ${Object.values(PayrollStatus).join(', ')}`,
  })
  status?: PayrollStatus;
}
