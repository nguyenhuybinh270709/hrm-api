import { Body, Controller, Get, Post } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { EchoDto } from './dto/echo.dto';

interface HealthStatus {
  status: 'ok';
  database: 'up';
}

@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async check(): Promise<HealthStatus> {
    await this.prisma.$queryRaw`SELECT 1`;
    return { status: 'ok', database: 'up' };
  }

  @Post('echo')
  echo(@Body() dto: EchoDto): EchoDto {
    return dto;
  }

  @Get('crash')
  crash(): never {
    throw new Error('Lỗi thử nghiệm');
  }

  @Get('duplicate')
  async duplicate(): Promise<void> {
    await this.prisma.department.create({
      data: { name: 'Phòng Kỹ thuật', location: 'Hà Nội' },
    });
  }
}
