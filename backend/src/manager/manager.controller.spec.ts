import { ForbiddenException } from '@nestjs/common';
import { ManagerController } from './manager.controller';
import { OrderStatus } from '../order/entities/order.entity';
import type { AuthUser } from '../customer-auth/interfaces/auth-user.interface';

describe('ManagerController', () => {
  let controller: ManagerController;
  let orderRepo: any;
  let tableRepo: any;
  let usersRepo: any;
  let assistanceRepo: any;

  beforeEach(() => {
    orderRepo = {
      find: jest.fn(),
      count: jest.fn(),
    };
    tableRepo = {
      find: jest.fn(),
    };
    usersRepo = {
      count: jest.fn(),
    };
    assistanceRepo = {
      count: jest.fn(),
    };

    controller = new ManagerController(
      orderRepo,
      tableRepo,
      usersRepo,
      assistanceRepo,
    );
  });

  it('returns live restaurant metrics for MANAGER and ADMIN', async () => {
    orderRepo.find
      .mockResolvedValueOnce([
        { id: 1, total: 50, finalTotal: 55, isPaid: true, status: OrderStatus.COMPLETED },
        { id: 2, total: 30, finalTotal: null, isPaid: false, status: OrderStatus.PREPARING },
      ])
      .mockResolvedValueOnce([
        {
          id: 2,
          orderId: 'ORD-2',
          tableNumber: 'T2',
          status: OrderStatus.PREPARING,
          total: 30,
          isPaid: false,
          createdAt: new Date(),
        },
      ]);
    orderRepo.count.mockResolvedValue(1);
    tableRepo.find.mockResolvedValue([
      { id: 't1', occupancyStatus: 'occupied' },
      { id: 't2', occupancyStatus: 'available' },
    ]);
    usersRepo.count.mockResolvedValue(4);
    assistanceRepo.count.mockResolvedValue(2);

    const res = await controller.getDashboardMetrics({
      userId: 'mgr-1',
      role: 'MANAGER',
      restaurantId: 'rest-1',
    } as unknown as AuthUser);

    expect(res.success).toBe(true);
    expect(res.data).toMatchObject({
      role: 'MANAGER',
      todayRevenue: 55,
      todayOrdersCount: 2,
      activeOrdersCount: 1,
      pendingAssistanceCount: 2,
      activeStaffCount: 4,
      tables: { total: 2, occupied: 1, available: 1 },
    });
    expect(res.data.recentOrders).toHaveLength(1);
  });

  it('rejects non-manager/non-admin roles such as WAITER', async () => {
    await expect(
      controller.getDashboardMetrics({
        userId: 'waiter-1',
        role: 'WAITER',
        restaurantId: 'rest-1',
      } as unknown as AuthUser),
    ).rejects.toThrow(ForbiddenException);
  });
});
