import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import { LeaveStatus } from '../leave.constants';

export class ListLeaveRequestsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    description: 'Lọc theo trạng thái đơn',
    enum: Object.values(LeaveStatus),
    example: LeaveStatus.PENDING,
  })
  @IsOptional()
  @IsIn(Object.values(LeaveStatus), {
    message: `status phải là một trong: ${Object.values(LeaveStatus).join(', ')}`,
  })
  status?: LeaveStatus;
}
