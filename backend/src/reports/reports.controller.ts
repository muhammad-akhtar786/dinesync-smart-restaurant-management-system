import {
  Controller,
  Get,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AdminGuard } from '../admin-auth/guards/admin.guard';
import { PermissionGuard } from '../admin-auth/guards/permission.guard';
import { RequirePermission } from '../admin-auth/decorators/require-permission.decorator';
import { CurrentUser } from '../customer-auth/decorators/current-user.decorator';
import type { AuthUser } from '../customer-auth/interfaces/auth-user.interface';
import { ReportsService } from './reports.service';

@Controller('api/reports')
@UseGuards(AdminGuard, PermissionGuard)
@RequirePermission('report:view')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('revenue')
  async getRevenueReport(
    @CurrentUser() user: AuthUser,
    @Query('timeRange') timeRange: 'daily' | 'weekly' | 'monthly' = 'daily',
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    const data = await this.reportsService.getRevenueReport(
      user.restaurantId,
      timeRange,
      startDate,
      endDate,
    );
    return {
      success: true,
      data,
    };
  }

  @Get('top-items')
  async getTopMenuItems(
    @CurrentUser() user: AuthUser,
    @Query('timeRange') timeRange: 'daily' | 'weekly' | 'monthly' = 'daily',
    @Query('limit') limit: number = 5,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    const data = await this.reportsService.getTopMenuItems(
      user.restaurantId,
      timeRange,
      Number(limit),
      startDate,
      endDate,
    );
    return {
      success: true,
      data,
    };
  }

  @Get('peak-hours')
  async getPeakHours(
    @CurrentUser() user: AuthUser,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    const data = await this.reportsService.getPeakHours(
      user.restaurantId,
      startDate,
      endDate,
    );
    return {
      success: true,
      data,
    };
  }

  @Get('stats')
  async getReportStats(
    @CurrentUser() user: AuthUser,
    @Query('timeRange') timeRange: 'daily' | 'weekly' | 'monthly' = 'daily',
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    const data = await this.reportsService.getReportStats(
      user.restaurantId,
      timeRange,
      startDate,
      endDate,
    );
    return {
      success: true,
      data,
    };
  }
}
