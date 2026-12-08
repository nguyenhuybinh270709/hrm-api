import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { EmployeeStatus } from '../../common/enums/employee-status.enum';
import { Role } from '../../common/enums/role.enum';
import { normalizeEmail } from '../../common/transformers/normalize-email.transformer';

export class CreateEmployeeDto {
  @IsString()
  @IsNotEmpty({ message: 'Tên không được để trống' })
  @MaxLength(50)
  firstName: string;

  @IsString()
  @IsNotEmpty({ message: 'Họ không được để trống' })
  @MaxLength(50)
  lastName: string;

  @Transform(normalizeEmail)
  @IsEmail({}, { message: 'Email không hợp lệ' })
  @MaxLength(150)
  email: string;

  @IsString()
  @MinLength(8, { message: 'Mật khẩu phải có ít nhất 8 ký tự' })
  @MaxLength(72, { message: 'Mật khẩu không được dài quá 72 ký tự' })
  password: string;

  @IsOptional()
  @IsEnum(Role, { message: 'Vai trò không hợp lệ' })
  role?: Role;

  @IsOptional()
  @IsInt()
  @Min(1)
  departmentId?: number | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  jobTitleId?: number | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  managerId?: number | null;

  @IsOptional()
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'Lương tối đa 2 chữ số thập phân' },
  )
  @Min(0.01, { message: 'Lương cơ bản phải lớn hơn 0' })
  @Max(99999999.99)
  baseSalary?: number | null;

  @IsOptional()
  @IsEnum(EmployeeStatus, { message: 'Trạng thái không hợp lệ' })
  status?: EmployeeStatus;
}
