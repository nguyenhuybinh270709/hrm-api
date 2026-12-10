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
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import type { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import { Paginated } from '../common/interfaces/paginated.interface';
import { parseIdPipe } from '../common/pipes/parse-id.pipe';
import { CreateLeaveRequestDto } from './dto/create-leave-request.dto';
import { ListLeaveRequestsQueryDto } from './dto/list-leave-requests.query';
import { LeaveRequestView } from './leave-request.select';
import { LeaveRequestsService } from './leave-requests.service';

@ApiTags('Leave requests')
@ApiBearerAuth()
@Controller('leave-requests')
export class LeaveRequestsController {
  constructor(private readonly leaveRequestsService: LeaveRequestsService) {}

  @ApiOperation({ summary: 'Nộp đơn nghỉ phép của chính mình (mọi vai trò)' })
  @Post()
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateLeaveRequestDto,
  ): Promise<LeaveRequestView> {
    return this.leaveRequestsService.create(user, dto);
  }

  @ApiOperation({
    summary:
      'Danh sách đơn nghỉ phép theo phạm vi quyền: USER thấy đơn của mình, MANAGER thấy đơn của mình và cấp dưới trực tiếp, HR_MANAGER và ADMIN thấy tất cả',
  })
  @Get()
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListLeaveRequestsQueryDto,
  ): Promise<Paginated<LeaveRequestView>> {
    return this.leaveRequestsService.findAll(user, query);
  }

  @ApiOperation({ summary: 'Quản lý trực tiếp duyệt cấp 1 (MANAGER)' })
  @Roles(Role.MANAGER)
  @Patch(':id/approve-manager')
  approveByManager(
    @Param('id', parseIdPipe) id: number,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<LeaveRequestView> {
    return this.leaveRequestsService.approveByManager(id, user);
  }

  @ApiOperation({
    summary: 'HR duyệt cấp cuối, đơn chính thức có hiệu lực (HR_MANAGER)',
  })
  @Roles(Role.HR_MANAGER)
  @Patch(':id/approve-hr')
  approveByHr(
    @Param('id', parseIdPipe) id: number,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<LeaveRequestView> {
    return this.leaveRequestsService.approveByHr(id, user);
  }

  @ApiOperation({
    summary:
      'Từ chối đơn: MANAGER từ chối đơn PENDING của cấp dưới, HR_MANAGER từ chối đơn đã qua cấp 1',
  })
  @Roles(Role.MANAGER, Role.HR_MANAGER)
  @Patch(':id/reject')
  reject(
    @Param('id', parseIdPipe) id: number,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<LeaveRequestView> {
    return this.leaveRequestsService.reject(id, user);
  }
}
