import { IsInt, IsNotEmpty, IsString, Max, Min } from 'class-validator';

export class EchoDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsInt()
  @Min(1)
  @Max(150)
  age: number;
}
