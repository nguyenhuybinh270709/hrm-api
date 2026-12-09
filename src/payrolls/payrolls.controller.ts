import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Actor } from '../common/decorators/actor.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import type { ActorContext } from '../common/interfaces/actor-context.interface';
import type { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import { Paginated } from '../common/interfaces/paginated.interface';
import { parseIdPipe } from '../common/pipes/parse-id.pipe';
import { ListPayrollsQueryDto } from './dto/list-payrolls.query';
import { ProcessPayrollDto } from './dto/process-payroll.dto';
import { PayrollView, ProcessPayrollResult } from './payroll.select';
import { PayrollsService } from './payrolls.service';

@Controller('payrolls')
export class PayrollsController {
  constructor(private readonly payrollsService: PayrollsService) {}

  @Roles(Role.HR_MANAGER)
  @Post('process')
  process(
    @Body() dto: ProcessPayrollDto,
    @Actor() actor: ActorContext,
  ): Promise<ProcessPayrollResult> {
    return this.payrollsService.process(dto, actor);
  }

  @Get()
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListPayrollsQueryDto,
  ): Promise<Paginated<PayrollView>> {
    return this.payrollsService.findAll(user, query);
  }

  @Get(':id')
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', parseIdPipe) id: number,
  ): Promise<PayrollView> {
    return this.payrollsService.findOne(user, id);
  }

  @Roles(Role.HR_MANAGER)
  @Patch(':id/pay')
  markPaid(
    @Param('id', parseIdPipe) id: number,
    @Actor() actor: ActorContext,
  ): Promise<PayrollView> {
    return this.payrollsService.markPaid(id, actor);
  }
}
