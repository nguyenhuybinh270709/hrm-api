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

@Roles(Role.HR_MANAGER, Role.ADMIN)
@Controller('employees')
export class EmployeesController {
  constructor(private readonly employeesService: EmployeesService) {}

  @Post()
  create(
    @Body() dto: CreateEmployeeDto,
    @Actor() actor: ActorContext,
  ): Promise<EmployeeView> {
    return this.employeesService.create(dto, actor);
  }

  @Get()
  findAll(
    @Query() query: ListEmployeesQueryDto,
  ): Promise<Paginated<EmployeeView>> {
    return this.employeesService.findAll(query);
  }

  @Patch(':id')
  update(
    @Param('id', parseIdPipe) id: number,
    @Body() dto: UpdateEmployeeDto,
    @Actor() actor: ActorContext,
  ): Promise<EmployeeView> {
    return this.employeesService.update(id, dto, actor);
  }

  @Delete(':id')
  remove(
    @Param('id', parseIdPipe) id: number,
    @Actor() actor: ActorContext,
  ): Promise<EmployeeView> {
    return this.employeesService.remove(id, actor);
  }
}
