import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { EmployeeView } from './employee.select';
import { EmployeesService } from './employees.service';

@ApiTags('Profile')
@ApiBearerAuth()
@Controller('profile')
export class ProfileController {
  constructor(private readonly employeesService: EmployeesService) {}

  @ApiOperation({ summary: 'Xem hồ sơ của chính mình (mọi vai trò)' })
  @Get()
  getProfile(@CurrentUser('id') userId: number): Promise<EmployeeView> {
    return this.employeesService.getProfile(userId);
  }
}
