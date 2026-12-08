import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { parseIdPipe } from '../common/pipes/parse-id.pipe';
import { Department } from '../generated/prisma/client';
import { DepartmentsService } from './departments.service';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { UpdateDepartmentDto } from './dto/update-department.dto';

@Roles(Role.ADMIN)
@Controller('departments')
export class DepartmentsController {
  constructor(private readonly departmentsService: DepartmentsService) {}

  @Post()
  create(@Body() dto: CreateDepartmentDto): Promise<Department> {
    return this.departmentsService.create(dto);
  }

  @Roles(Role.HR_MANAGER, Role.ADMIN)
  @Get()
  findAll(): Promise<Department[]> {
    return this.departmentsService.findAll();
  }

  @Patch(':id')
  update(
    @Param('id', parseIdPipe) id: number,
    @Body() dto: UpdateDepartmentDto,
  ): Promise<Department> {
    return this.departmentsService.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id', parseIdPipe) id: number): Promise<Department> {
    return this.departmentsService.remove(id);
  }
}
