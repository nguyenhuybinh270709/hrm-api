import { Body, Controller, Get, Post } from '@nestjs/common';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import type { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import { PrismaService } from '../prisma/prisma.service';
import { EchoDto } from './dto/echo.dto';

interface HealthStatus {
  status: 'ok';
  database: 'up';
}

@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get()
  async check(): Promise<HealthStatus> {
    await this.prisma.$queryRaw`SELECT 1`;
    return { status: 'ok', database: 'up' };
  }

  @Get('me')
  me(@CurrentUser() user: AuthenticatedUser): AuthenticatedUser {
    return user;
  }

  @Roles(Role.HR_MANAGER, Role.ADMIN)
  @Get('hr-only')
  hrOnly(): { message: string } {
    return { message: 'Bạn là HR_MANAGER hoặc ADMIN' };
  }

  @Roles(Role.HR_MANAGER)
  @Get('hr-strict')
  hrStrict(): { message: string } {
    return { message: 'Chỉ HR_MANAGER mới vào được' };
  }

  @Public()
  @Post('echo')
  echo(@Body() dto: EchoDto): EchoDto {
    return dto;
  }

  @Public()
  @Get('crash')
  crash(): never {
    throw new Error('Lỗi thử nghiệm');
  }

  @Public()
  @Get('duplicate')
  async duplicate(): Promise<void> {
    await this.prisma.department.create({
      data: { name: 'Phòng Kỹ thuật', location: 'Hà Nội' },
    });
  }
}
