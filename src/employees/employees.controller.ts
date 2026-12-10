import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Actor } from '../common/decorators/actor.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import type { ActorContext } from '../common/interfaces/actor-context.interface';
import { Paginated } from '../common/interfaces/paginated.interface';
import { parseIdPipe } from '../common/pipes/parse-id.pipe';
import { CreateEmployeeDto } from './dto/create-employee.dto';
import { ListEmployeesQueryDto } from './dto/list-employees.query';
import { UpdateEmployeeDto } from './dto/update-employee.dto';
import { EmployeeView } from './employee.select';
import { EmployeesService } from './employees.service';

@ApiTags('Employees')
@ApiBearerAuth()
@Roles(Role.HR_MANAGER, Role.ADMIN)
@Controller('employees')
export class EmployeesController {
  constructor(private readonly employeesService: EmployeesService) {}

  @ApiOperation({ summary: 'Tạo nhân viên (HR_MANAGER, ADMIN)' })
  @Post()
  create(
    @Body() dto: CreateEmployeeDto,
    @Actor() actor: ActorContext,
  ): Promise<EmployeeView> {
    return this.employeesService.create(dto, actor);
  }

  @ApiOperation({
    summary:
      'Danh sách nhân viên, có tìm kiếm và phân trang (HR_MANAGER, ADMIN)',
  })
  @Get()
  findAll(
    @Query() query: ListEmployeesQueryDto,
  ): Promise<Paginated<EmployeeView>> {
    return this.employeesService.findAll(query);
  }

  @ApiOperation({ summary: 'Cập nhật nhân viên (HR_MANAGER, ADMIN)' })
  @Patch(':id')
  update(
    @Param('id', parseIdPipe) id: number,
    @Body() dto: UpdateEmployeeDto,
    @Actor() actor: ActorContext,
  ): Promise<EmployeeView> {
    return this.employeesService.update(id, dto, actor);
  }

  @ApiOperation({
    summary: 'Cho nhân viên nghỉ việc, chuyển TERMINATED (HR_MANAGER, ADMIN)',
  })
  @Delete(':id')
  remove(
    @Param('id', parseIdPipe) id: number,
    @Actor() actor: ActorContext,
  ): Promise<EmployeeView> {
    return this.employeesService.remove(id, actor);
  }
}
