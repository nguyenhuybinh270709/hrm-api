import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { JobTitle } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateJobTitleDto } from './dto/create-job-title.dto';
import { UpdateJobTitleDto } from './dto/update-job-title.dto';

const INVALID_RANGE = 'Lương tối đa phải lớn hơn hoặc bằng lương tối thiểu';

@Injectable()
export class JobTitlesService {
  constructor(private readonly prisma: PrismaService) {}

  create(dto: CreateJobTitleDto): Promise<JobTitle> {
    this.assertValidRange(dto.salaryRangeMin, dto.salaryRangeMax);
    return this.prisma.jobTitle.create({ data: dto });
  }

  findAll(): Promise<JobTitle[]> {
    return this.prisma.jobTitle.findMany({ orderBy: { id: 'asc' } });
  }

  async update(id: number, dto: UpdateJobTitleDto): Promise<JobTitle> {
    const current = await this.prisma.jobTitle.findUnique({ where: { id } });

    if (!current) {
      throw new NotFoundException(
        'Không tìm thấy chức danh có ID được yêu cầu',
      );
    }

    this.assertValidRange(
      dto.salaryRangeMin ?? current.salaryRangeMin.toNumber(),
      dto.salaryRangeMax ?? current.salaryRangeMax.toNumber(),
    );

    return this.prisma.jobTitle.update({ where: { id }, data: dto });
  }

  remove(id: number): Promise<JobTitle> {
    return this.prisma.jobTitle.delete({ where: { id } });
  }

  private assertValidRange(min: number, max: number): void {
    if (max < min) {
      throw new BadRequestException(INVALID_RANGE);
    }
  }
}
