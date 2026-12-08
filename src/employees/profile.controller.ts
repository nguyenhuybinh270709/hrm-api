import { Controller, Get } from '@nestjs/common';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { EmployeeView } from './employee.select';
import { EmployeesService } from './employees.service';

@Controller('profile')
export class ProfileController {
  constructor(private readonly employeesService: EmployeesService) {}

  @Get()
  getProfile(@CurrentUser('id') userId: number): Promise<EmployeeView> {
    return this.employeesService.getProfile(userId);
  }
}
