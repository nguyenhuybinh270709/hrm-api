import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { parseIdPipe } from '../common/pipes/parse-id.pipe';
import { Department } from '../generated/prisma/client';
import { DepartmentsService } from './departments.service';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { UpdateDepartmentDto } from './dto/update-department.dto';

@ApiTags('Departments')
@ApiBearerAuth()
@Roles(Role.ADMIN)
@Controller('departments')
export class DepartmentsController {
  constructor(private readonly departmentsService: DepartmentsService) {}

  @ApiOperation({ summary: 'Tạo phòng ban (ADMIN)' })
  @Post()
  create(@Body() dto: CreateDepartmentDto): Promise<Department> {
    return this.departmentsService.create(dto);
  }

  @ApiOperation({ summary: 'Danh sách phòng ban (HR_MANAGER, ADMIN)' })
  @Roles(Role.HR_MANAGER, Role.ADMIN)
  @Get()
  findAll(): Promise<Department[]> {
    return this.departmentsService.findAll();
  }

  @ApiOperation({ summary: 'Cập nhật phòng ban (ADMIN)' })
  @Patch(':id')
  update(
    @Param('id', parseIdPipe) id: number,
    @Body() dto: UpdateDepartmentDto,
  ): Promise<Department> {
    return this.departmentsService.update(id, dto);
  }

  @ApiOperation({ summary: 'Xóa phòng ban (ADMIN)' })
  @Delete(':id')
  remove(@Param('id', parseIdPipe) id: number): Promise<Department> {
    return this.departmentsService.remove(id);
  }
}
