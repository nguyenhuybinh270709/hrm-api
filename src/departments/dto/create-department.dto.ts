import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateDepartmentDto {
  @ApiProperty({
    description: 'Tên phòng ban (không trùng)',
    example: 'Phòng Kỹ thuật',
    maxLength: 100,
  })
  @IsString()
  @IsNotEmpty({ message: 'Tên phòng ban không được để trống' })
  @MaxLength(100)
  name: string;

  @ApiPropertyOptional({
    description: 'Ngân sách của phòng ban, tối đa 2 chữ số thập phân',
    example: 500000,
    minimum: 0,
  })
  @IsOptional()
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'Ngân sách tối đa 2 chữ số thập phân' },
  )
  @Min(0, { message: 'Ngân sách không được âm' })
  @Max(9999999999.99)
  budget?: number;

  @ApiProperty({
    description: 'Địa điểm làm việc',
    example: 'Hà Nội',
    maxLength: 150,
  })
  @IsString()
  @IsNotEmpty({ message: 'Địa điểm không được để trống' })
  @MaxLength(150)
  location: string;
}
