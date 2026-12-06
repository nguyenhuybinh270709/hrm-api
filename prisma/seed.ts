import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import * as bcrypt from 'bcrypt';
import { Role } from '../src/common/enums/role.enum';
import { PrismaClient } from '../src/generated/prisma/client';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

interface SeedEmployee {
  email: string;
  firstName: string;
  lastName: string;
  role: Role;
  baseSalary: number;
  managerId?: number;
}

async function main(): Promise<void> {
  const password = await bcrypt.hash('Password@123', 10);

  const department = await prisma.department.upsert({
    where: { name: 'Phòng Kỹ thuật' },
    update: {},
    create: { name: 'Phòng Kỹ thuật', budget: 500000, location: 'Hà Nội' },
  });

  const jobTitle = await prisma.jobTitle.upsert({
    where: { title: 'Software Engineer' },
    update: {},
    create: {
      title: 'Software Engineer',
      salaryRangeMin: 1000,
      salaryRangeMax: 5000,
    },
  });

  const upsertEmployee = (data: SeedEmployee) =>
    prisma.employee.upsert({
      where: { email: data.email },
      update: {},
      create: {
        ...data,
        password,
        departmentId: department.id,
        jobTitleId: jobTitle.id,
      },
    });

  await upsertEmployee({
    email: 'admin@hrm.local',
    firstName: 'An',
    lastName: 'Nguyễn',
    role: Role.ADMIN,
    baseSalary: 4000,
  });

  await upsertEmployee({
    email: 'hr@hrm.local',
    firstName: 'Hà',
    lastName: 'Trần',
    role: Role.HR_MANAGER,
    baseSalary: 3000,
  });

  const manager = await upsertEmployee({
    email: 'manager@hrm.local',
    firstName: 'Minh',
    lastName: 'Lê',
    role: Role.MANAGER,
    baseSalary: 3500,
  });

  await upsertEmployee({
    email: 'user@hrm.local',
    firstName: 'Uyên',
    lastName: 'Phạm',
    role: Role.USER,
    baseSalary: 2000,
    managerId: manager.id,
  });

  console.log('Đã seed dữ liệu mẫu');
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
