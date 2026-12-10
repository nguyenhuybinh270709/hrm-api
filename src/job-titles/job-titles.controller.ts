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
import { JobTitle } from '../generated/prisma/client';
import { CreateJobTitleDto } from './dto/create-job-title.dto';
import { UpdateJobTitleDto } from './dto/update-job-title.dto';
import { JobTitlesService } from './job-titles.service';

@ApiTags('Job titles')
@ApiBearerAuth()
@Roles(Role.HR_MANAGER, Role.ADMIN)
@Controller('job-titles')
export class JobTitlesController {
  constructor(private readonly jobTitlesService: JobTitlesService) {}

  @ApiOperation({ summary: 'Tạo chức danh (HR_MANAGER, ADMIN)' })
  @Post()
  create(@Body() dto: CreateJobTitleDto): Promise<JobTitle> {
    return this.jobTitlesService.create(dto);
  }

  @ApiOperation({ summary: 'Danh sách chức danh (HR_MANAGER, ADMIN)' })
  @Get()
  findAll(): Promise<JobTitle[]> {
    return this.jobTitlesService.findAll();
  }

  @ApiOperation({ summary: 'Cập nhật chức danh (HR_MANAGER, ADMIN)' })
  @Patch(':id')
  update(
    @Param('id', parseIdPipe) id: number,
    @Body() dto: UpdateJobTitleDto,
  ): Promise<JobTitle> {
    return this.jobTitlesService.update(id, dto);
  }

  @ApiOperation({ summary: 'Xóa chức danh (HR_MANAGER, ADMIN)' })
  @Delete(':id')
  remove(@Param('id', parseIdPipe) id: number): Promise<JobTitle> {
    return this.jobTitlesService.remove(id);
  }
}
