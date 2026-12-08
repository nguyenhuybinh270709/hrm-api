import { Injectable } from '@nestjs/common';
import { Department } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { UpdateDepartmentDto } from './dto/update-department.dto';

@Injectable()
export class DepartmentsService {
  constructor(private readonly prisma: PrismaService) {}

  create(dto: CreateDepartmentDto): Promise<Department> {
    return this.prisma.department.create({ data: dto });
  }

  findAll(): Promise<Department[]> {
    return this.prisma.department.findMany({ orderBy: { id: 'asc' } });
  }

  update(id: number, dto: UpdateDepartmentDto): Promise<Department> {
    return this.prisma.department.update({ where: { id }, data: dto });
  }

  remove(id: number): Promise<Department> {
    return this.prisma.department.delete({ where: { id } });
  }
}
