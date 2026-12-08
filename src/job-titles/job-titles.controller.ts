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
import { JobTitle } from '../generated/prisma/client';
import { CreateJobTitleDto } from './dto/create-job-title.dto';
import { UpdateJobTitleDto } from './dto/update-job-title.dto';
import { JobTitlesService } from './job-titles.service';

@Roles(Role.HR_MANAGER, Role.ADMIN)
@Controller('job-titles')
export class JobTitlesController {
  constructor(private readonly jobTitlesService: JobTitlesService) {}

  @Post()
  create(@Body() dto: CreateJobTitleDto): Promise<JobTitle> {
    return this.jobTitlesService.create(dto);
  }

  @Get()
  findAll(): Promise<JobTitle[]> {
    return this.jobTitlesService.findAll();
  }

  @Patch(':id')
  update(
    @Param('id', parseIdPipe) id: number,
    @Body() dto: UpdateJobTitleDto,
  ): Promise<JobTitle> {
    return this.jobTitlesService.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id', parseIdPipe) id: number): Promise<JobTitle> {
    return this.jobTitlesService.remove(id);
  }
}
