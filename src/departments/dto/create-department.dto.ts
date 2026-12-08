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
  @IsString()
  @IsNotEmpty({ message: 'Tên phòng ban không được để trống' })
  @MaxLength(100)
  name: string;

  @IsOptional()
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'Ngân sách tối đa 2 chữ số thập phân' },
  )
  @Min(0, { message: 'Ngân sách không được âm' })
  @Max(9999999999.99)
  budget?: number;

  @IsString()
  @IsNotEmpty({ message: 'Địa điểm không được để trống' })
  @MaxLength(150)
  location: string;
}
