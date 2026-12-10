import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class RefreshTokenDto {
  @ApiProperty({
    description: 'Refresh token nhận được khi đăng nhập hoặc làm mới token',
    example: '9f2c4b7e1a6d4c3b8e5f0a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d',
  })
  @IsString()
  @IsNotEmpty({ message: 'refresh_token không được để trống' })
  refresh_token: string;
}
