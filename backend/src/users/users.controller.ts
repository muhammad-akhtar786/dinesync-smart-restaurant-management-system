import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Patch,
  Body,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { UsersService } from './users.service';
import { AdminGuard } from '../admin-auth/guards/admin.guard';
import { PermissionGuard } from '../admin-auth/guards/permission.guard';
import { RequirePermission } from '../admin-auth/decorators/require-permission.decorator';
import { CurrentUser } from '../customer-auth/decorators/current-user.decorator';
import type { AuthUser } from '../customer-auth/interfaces/auth-user.interface';
import { CreateWaiterDto } from './dto/create-waiter.dto';
import { UpdateWaiterDto } from './dto/update-waiter.dto';
import { CreateKitchenStaffDto } from './dto/create-kitchen-staff.dto';
import { UpdateKitchenStaffDto } from './dto/update-kitchen-staff.dto';

@Controller('api/admin/users')
@UseGuards(AdminGuard, PermissionGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('waiters')
  @RequirePermission('user:read')
  async getWaiters(@CurrentUser() user: AuthUser) {
    return this.usersService.getWaiters(user.restaurantId);
  }

  @Get('waiters/:id')
  @RequirePermission('user:read')
  async getWaiterById(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.usersService.getWaiterById(id, user.restaurantId);
  }

  @Post('waiters')
  @RequirePermission('user:create')
  @HttpCode(HttpStatus.CREATED)
  async createWaiter(
    @Body() dto: CreateWaiterDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.usersService.createWaiter(dto, user.restaurantId);
  }

  @Put('waiters/:id')
  @RequirePermission('user:update')
  @HttpCode(HttpStatus.OK)
  async updateWaiter(
    @Param('id') id: string,
    @Body() dto: UpdateWaiterDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.usersService.updateWaiter(id, dto, user.restaurantId);
  }

  @Delete('waiters/:id')
  @RequirePermission('user:delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteWaiter(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    await this.usersService.deleteWaiter(id, user.restaurantId);
  }

  @Patch('waiters/:id/suspend')
  @RequirePermission('user:update')
  @HttpCode(HttpStatus.OK)
  async suspendWaiter(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    await this.usersService.suspendWaiter(id, user.restaurantId);
    return { message: 'Waiter status updated successfully' };
  }

  // ============= KITCHEN STAFF ENDPOINTS =============

  @Get('kitchen')
  @RequirePermission('user:read')
  async getKitchenStaff(@CurrentUser() user: AuthUser) {
    return this.usersService.getKitchenStaff(user.restaurantId);
  }

  @Get('kitchen/:id')
  @RequirePermission('user:read')
  async getKitchenStaffById(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.usersService.getKitchenStaffById(id, user.restaurantId);
  }

  @Post('kitchen')
  @RequirePermission('user:create')
  @HttpCode(HttpStatus.CREATED)
  async createKitchenStaff(
    @Body() dto: CreateKitchenStaffDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.usersService.createKitchenStaff(dto, user.restaurantId);
  }

  @Put('kitchen/:id')
  @RequirePermission('user:update')
  @HttpCode(HttpStatus.OK)
  async updateKitchenStaff(
    @Param('id') id: string,
    @Body() dto: UpdateKitchenStaffDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.usersService.updateKitchenStaff(id, dto, user.restaurantId);
  }

  @Delete('kitchen/:id')
  @RequirePermission('user:delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteKitchenStaff(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    await this.usersService.deleteKitchenStaff(id, user.restaurantId);
  }

  @Patch('kitchen/:id/suspend')
  @RequirePermission('user:update')
  @HttpCode(HttpStatus.OK)
  async suspendKitchenStaff(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    await this.usersService.suspendKitchenStaff(id, user.restaurantId);
    return { message: 'Kitchen staff status updated successfully' };
  }

  // ============= CUSTOMER MANAGEMENT ENDPOINTS =============

  @Get('customers')
  @RequirePermission('user:read')
  async getCustomers(
    @CurrentUser() user: AuthUser,
    @Query('search') search?: string,
    @Query('status') status?: 'ACTIVE' | 'SUSPENDED',
  ) {
    return this.usersService.getCustomers(user.restaurantId, {
      search,
      status,
    });
  }

  @Get('customers/:id')
  @RequirePermission('user:read')
  async getCustomerById(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.usersService.getCustomerById(id, user.restaurantId);
  }

  @Patch('customers/:id/suspend')
  @RequirePermission('user:update')
  @HttpCode(HttpStatus.OK)
  async toggleCustomerStatus(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.usersService.toggleCustomerStatus(id, user.restaurantId);
  }
}

