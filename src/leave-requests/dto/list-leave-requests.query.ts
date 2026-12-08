import { IsIn, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import { LeaveStatus } from '../leave.constants';

export class ListLeaveRequestsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(Object.values(LeaveStatus), {
    message: `status phải là một trong: ${Object.values(LeaveStatus).join(', ')}`,
  })
  status?: LeaveStatus;
}
