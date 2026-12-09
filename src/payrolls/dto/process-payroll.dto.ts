import { IsISO8601, Matches } from 'class-validator';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const DATE_MESSAGE = 'phải là ngày hợp lệ theo định dạng YYYY-MM-DD';

export class ProcessPayrollDto {
  @Matches(DATE_PATTERN, { message: `payPeriodStart ${DATE_MESSAGE}` })
  @IsISO8601({ strict: true }, { message: `payPeriodStart ${DATE_MESSAGE}` })
  payPeriodStart: string;

  @Matches(DATE_PATTERN, { message: `payPeriodEnd ${DATE_MESSAGE}` })
  @IsISO8601({ strict: true }, { message: `payPeriodEnd ${DATE_MESSAGE}` })
  payPeriodEnd: string;
}
