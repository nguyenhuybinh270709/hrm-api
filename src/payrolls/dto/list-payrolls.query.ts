import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Min } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import { PayrollStatus } from '../payroll.constants';

export class ListPayrollsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  employeeId?: number;

  @IsOptional()
  @IsIn(Object.values(PayrollStatus), {
    message: `status phải là một trong: ${Object.values(PayrollStatus).join(', ')}`,
  })
  status?: PayrollStatus;
}
