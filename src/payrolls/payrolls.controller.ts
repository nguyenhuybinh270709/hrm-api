import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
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

@ApiTags('Payrolls')
@ApiBearerAuth()
@Controller('payrolls')
export class PayrollsController {
  constructor(private readonly payrollsService: PayrollsService) {}

  @ApiOperation({
    summary:
      'Chạy tính lương cho kỳ lương, khấu trừ ngày nghỉ không hợp lệ (HR_MANAGER)',
  })
  @Roles(Role.HR_MANAGER)
  @Post('process')
  process(
    @Body() dto: ProcessPayrollDto,
    @Actor() actor: ActorContext,
  ): Promise<ProcessPayrollResult> {
    return this.payrollsService.process(dto, actor);
  }

  @ApiOperation({
    summary:
      'Danh sách phiếu lương: USER và MANAGER chỉ thấy phiếu của mình, HR_MANAGER và ADMIN thấy toàn công ty',
  })
  @Get()
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListPayrollsQueryDto,
  ): Promise<Paginated<PayrollView>> {
    return this.payrollsService.findAll(user, query);
  }

  @ApiOperation({
    summary:
      'Chi tiết phiếu lương (chỉ xem được phiếu của mình, trừ HR_MANAGER và ADMIN)',
  })
  @Get(':id')
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', parseIdPipe) id: number,
  ): Promise<PayrollView> {
    return this.payrollsService.findOne(user, id);
  }

  @ApiOperation({
    summary:
      'Đánh dấu phiếu lương đã thanh toán, PENDING sang PAID (HR_MANAGER)',
  })
  @Roles(Role.HR_MANAGER)
  @Patch(':id/pay')
  markPaid(
    @Param('id', parseIdPipe) id: number,
    @Actor() actor: ActorContext,
  ): Promise<PayrollView> {
    return this.payrollsService.markPaid(id, actor);
  }
}
