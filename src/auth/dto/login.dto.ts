import { ApiProperty } from '@nestjs/swagger';

export class LoginDto {
  @ApiProperty({
    description: 'Email đăng nhập',
    example: 'user@hrm.local',
  })
  email: string;

  @ApiProperty({
    description: 'Mật khẩu',
    example: 'Password@123',
  })
  password: string;
}
