import {
  IsNotEmpty,
  IsNumber,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateJobTitleDto {
  @IsString()
  @IsNotEmpty({ message: 'Tên chức danh không được để trống' })
  @MaxLength(100)
  title: string;

  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'Lương tối đa 2 chữ số thập phân' },
  )
  @Min(0.01, { message: 'Lương tối thiểu phải lớn hơn 0' })
  @Max(99999999.99)
  salaryRangeMin: number;

  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'Lương tối đa 2 chữ số thập phân' },
  )
  @Min(0.01)
  @Max(99999999.99)
  salaryRangeMax: number;
}
