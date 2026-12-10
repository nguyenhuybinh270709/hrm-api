import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsNotEmpty,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { normalizeEmail } from '../../common/transformers/normalize-email.transformer';

export class RegisterDto {
  @ApiProperty({ description: 'Tên', example: 'Uyên', maxLength: 50 })
  @IsString()
  @IsNotEmpty({ message: 'Tên không được để trống' })
  @MaxLength(50)
  firstName: string;

  @ApiProperty({ description: 'Họ', example: 'Phạm', maxLength: 50 })
  @IsString()
  @IsNotEmpty({ message: 'Họ không được để trống' })
  @MaxLength(50)
  lastName: string;

  @ApiProperty({
    description: 'Email (tự động chuyển về chữ thường)',
    example: 'nhanvien@hrm.local',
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
}
