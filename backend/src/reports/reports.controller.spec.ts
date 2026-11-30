import { Test, TestingModule } from '@nestjs/testing';
import { ReportsService } from './reports.service';
import { ReportsController } from './reports.controller';
import { AdminGuard } from '../admin-auth/guards/admin.guard';
import { PermissionGuard } from '../admin-auth/guards/permission.guard';

describe('ReportsController', () => {
  let controller: ReportsController;
  const reportsService = {
    getRevenueReport: jest.fn().mockResolvedValue([]),
    getTopMenuItems: jest.fn().mockResolvedValue([]),
    getPeakHours: jest.fn().mockResolvedValue([]),
    getReportStats: jest.fn().mockResolvedValue({}),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ReportsController],
      providers: [{ provide: ReportsService, useValue: reportsService }],
    }).compile();

    controller = module.get(ReportsController);
    jest.clearAllMocks();
  });

  it('passes the authenticated user restaurant to every report query', async () => {
    const user = {
      userId: 'admin-1',
      email: 'manager@example.com',
      role: 'ADMIN',
      restaurantId: 'restaurant-1',
    };

    await controller.getRevenueReport(user);
    await controller.getTopMenuItems(user);
    await controller.getPeakHours(user);
    await controller.getReportStats(user);

    expect(reportsService.getRevenueReport).toHaveBeenCalledWith(
      'restaurant-1',
      'daily',
      undefined,
      undefined,
    );
    expect(reportsService.getTopMenuItems).toHaveBeenCalledWith(
      'restaurant-1',
      'daily',
      5,
      undefined,
      undefined,
    );
    expect(reportsService.getPeakHours).toHaveBeenCalledWith(
      'restaurant-1',
      undefined,
      undefined,
    );
    expect(reportsService.getReportStats).toHaveBeenCalledWith(
      'restaurant-1',
      'daily',
      undefined,
      undefined,
    );
  });

  it('requires authenticated staff with report:view permission', () => {
    const guards = Reflect.getMetadata('__guards__', ReportsController);
    const requiredPermissions = Reflect.getMetadata(
      'permission',
      ReportsController,
    );

    expect(guards).toEqual([AdminGuard, PermissionGuard]);
    expect(requiredPermissions).toContain('report:view');
  });
});
