import { ApiProperty } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsNumber,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateJobTitleDto {
  @ApiProperty({
    description: 'Tên chức danh (không trùng)',
    example: 'Software Engineer',
    maxLength: 100,
  })
  @IsString()
  @IsNotEmpty({ message: 'Tên chức danh không được để trống' })
  @MaxLength(100)
  title: string;

  @ApiProperty({
    description: 'Mức lương thấp nhất của chức danh',
    example: 1000,
    minimum: 0.01,
  })
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'Lương tối đa 2 chữ số thập phân' },
  )
  @Min(0.01, { message: 'Lương tối thiểu phải lớn hơn 0' })
  @Max(99999999.99)
  salaryRangeMin: number;

  @ApiProperty({
    description: 'Mức lương cao nhất của chức danh',
    example: 5000,
    minimum: 0.01,
  })
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'Lương tối đa 2 chữ số thập phân' },
  )
  @Min(0.01)
  @Max(99999999.99)
  salaryRangeMax: number;
}
