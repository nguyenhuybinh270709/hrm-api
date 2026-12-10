import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { LeaveType } from '../leave.constants';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const DATE_MESSAGE = 'phải là ngày hợp lệ theo định dạng YYYY-MM-DD';

export class CreateLeaveRequestDto {
  @ApiProperty({
    description: 'Ngày bắt đầu nghỉ, định dạng YYYY-MM-DD',
    example: '2027-03-01',
  })
  @Matches(DATE_PATTERN, { message: `startDate ${DATE_MESSAGE}` })
  @IsISO8601({ strict: true }, { message: `startDate ${DATE_MESSAGE}` })
  startDate: string;

  @ApiProperty({
    description: 'Ngày kết thúc nghỉ (không trước ngày bắt đầu), YYYY-MM-DD',
    example: '2027-03-03',
  })
  @Matches(DATE_PATTERN, { message: `endDate ${DATE_MESSAGE}` })
  @IsISO8601({ strict: true }, { message: `endDate ${DATE_MESSAGE}` })
  endDate: string;

  @ApiProperty({
    description: 'Loại nghỉ phép',
    enum: Object.values(LeaveType),
    example: LeaveType.VACATION,
  })
  @IsIn(Object.values(LeaveType), {
    message: `type phải là một trong: ${Object.values(LeaveType).join(', ')}`,
  })
  type: LeaveType;

  @ApiPropertyOptional({
    description: 'Lý do nghỉ',
    example: 'Nghỉ phép năm',
    maxLength: 1000,
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string;
}
