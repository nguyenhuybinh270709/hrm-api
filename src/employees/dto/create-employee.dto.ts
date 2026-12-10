import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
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
  @ApiProperty({ description: 'Tên', example: 'Minh', maxLength: 50 })
  @IsString()
  @IsNotEmpty({ message: 'Tên không được để trống' })
  @MaxLength(50)
  firstName: string;

  @ApiProperty({ description: 'Họ', example: 'Lê', maxLength: 50 })
  @IsString()
  @IsNotEmpty({ message: 'Họ không được để trống' })
  @MaxLength(50)
  lastName: string;

  @ApiProperty({
    description: 'Email (tự động chuyển về chữ thường)',
    example: 'minh.le@hrm.local',
    maxLength: 150,
  })
  @Transform(normalizeEmail)
  @IsEmail({}, { message: 'Email không hợp lệ' })
  @MaxLength(150)
  email: string;

  @ApiProperty({
    description: 'Mật khẩu, từ 8 đến 72 ký tự',
    example: 'Password@123',
    minLength: 8,
    maxLength: 72,
  })
  @IsString()
  @MinLength(8, { message: 'Mật khẩu phải có ít nhất 8 ký tự' })
  @MaxLength(72, { message: 'Mật khẩu không được dài quá 72 ký tự' })
  password: string;

  @ApiPropertyOptional({
    description: 'Vai trò (mặc định USER). HR_MANAGER không được gán ADMIN',
    enum: Role,
    example: Role.USER,
  })
  @IsOptional()
  @IsEnum(Role, { message: 'Vai trò không hợp lệ' })
  role?: Role;

  @ApiPropertyOptional({
    description: 'ID phòng ban',
    example: 1,
    nullable: true,
    minimum: 1,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  departmentId?: number | null;

  @ApiPropertyOptional({
    description: 'ID chức danh',
    example: 1,
    nullable: true,
    minimum: 1,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  jobTitleId?: number | null;

  @ApiPropertyOptional({
    description: 'ID quản lý trực tiếp (phải là MANAGER đang ACTIVE)',
    example: 3,
    nullable: true,
    minimum: 1,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  managerId?: number | null;

  @ApiPropertyOptional({
    description: 'Lương cơ bản, lớn hơn 0, tối đa 2 chữ số thập phân',
    example: 2000,
    nullable: true,
    minimum: 0.01,
  })
  @IsOptional()
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'Lương tối đa 2 chữ số thập phân' },
  )
  @Min(0.01, { message: 'Lương cơ bản phải lớn hơn 0' })
  @Max(99999999.99)
  baseSalary?: number | null;

  @ApiPropertyOptional({
    description: 'Trạng thái (mặc định ACTIVE)',
    enum: EmployeeStatus,
    example: EmployeeStatus.ACTIVE,
  })
  @IsOptional()
  @IsEnum(EmployeeStatus, { message: 'Trạng thái không hợp lệ' })
  status?: EmployeeStatus;
}
