import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import type { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import { AuthService, AuthTokens, SafeEmployee } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { RegisterDto } from './dto/register.dto';
import { LocalAuthGuard } from './guards/local-auth.guard';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @ApiOperation({ summary: 'Đăng ký tài khoản mới (vai trò USER)' })
  @Public()
  @Post('register')
  register(@Body() dto: RegisterDto): Promise<SafeEmployee> {
    return this.authService.register(dto);
  }

  @ApiOperation({
    summary: 'Đăng nhập, nhận access_token (15 phút) và refresh_token (7 ngày)',
  })
  @ApiBody({ type: LoginDto })
  @Public()
  @UseGuards(LocalAuthGuard)
  @HttpCode(200)
  @Post('login')
  login(@CurrentUser() user: AuthenticatedUser): Promise<AuthTokens> {
    return this.authService.login(user);
  }

  @ApiOperation({
    summary: 'Đổi refresh_token lấy cặp token mới (token cũ bị thu hồi)',
  })
  @Public()
  @HttpCode(200)
  @Post('refresh')
  refresh(@Body() dto: RefreshTokenDto): Promise<AuthTokens> {
    return this.authService.refresh(dto.refresh_token);
  }

  @ApiOperation({ summary: 'Đăng xuất, thu hồi refresh_token đang dùng' })
  @ApiBearerAuth()
  @HttpCode(200)
  @Post('logout')
  async logout(
    @CurrentUser('id') userId: number,
    @Body() dto: RefreshTokenDto,
  ): Promise<{ message: string }> {
    await this.authService.logout(userId, dto.refresh_token);
    return { message: 'Đăng xuất thành công' };
  }
}
