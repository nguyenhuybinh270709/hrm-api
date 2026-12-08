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
  @Matches(DATE_PATTERN, { message: `startDate ${DATE_MESSAGE}` })
  @IsISO8601({ strict: true }, { message: `startDate ${DATE_MESSAGE}` })
  startDate: string;

  @Matches(DATE_PATTERN, { message: `endDate ${DATE_MESSAGE}` })
  @IsISO8601({ strict: true }, { message: `endDate ${DATE_MESSAGE}` })
  endDate: string;

  @IsIn(Object.values(LeaveType), {
    message: `type phải là một trong: ${Object.values(LeaveType).join(', ')}`,
  })
  type: LeaveType;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string;
}
