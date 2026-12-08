import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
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

@Controller('leave-requests')
export class LeaveRequestsController {
  constructor(private readonly leaveRequestsService: LeaveRequestsService) {}

  @Post()
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateLeaveRequestDto,
  ): Promise<LeaveRequestView> {
    return this.leaveRequestsService.create(user, dto);
  }

  @Get()
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListLeaveRequestsQueryDto,
  ): Promise<Paginated<LeaveRequestView>> {
    return this.leaveRequestsService.findAll(user, query);
  }

  @Roles(Role.MANAGER)
  @Patch(':id/approve-manager')
  approveByManager(
    @Param('id', parseIdPipe) id: number,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<LeaveRequestView> {
    return this.leaveRequestsService.approveByManager(id, user);
  }

  @Roles(Role.HR_MANAGER)
  @Patch(':id/approve-hr')
  approveByHr(
    @Param('id', parseIdPipe) id: number,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<LeaveRequestView> {
    return this.leaveRequestsService.approveByHr(id, user);
  }

  @Roles(Role.MANAGER, Role.HR_MANAGER)
  @Patch(':id/reject')
  reject(
    @Param('id', parseIdPipe) id: number,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<LeaveRequestView> {
    return this.leaveRequestsService.reject(id, user);
  }
}
