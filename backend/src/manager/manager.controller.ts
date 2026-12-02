import {
  Controller,
  Get,
  UseGuards,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, MoreThanOrEqual, Repository } from 'typeorm';
import { AdminGuard } from '../admin-auth/guards/admin.guard';
import { CurrentUser } from '../customer-auth/decorators/current-user.decorator';
import type { AuthUser } from '../customer-auth/interfaces/auth-user.interface';
import { Order, OrderStatus } from '../order/entities/order.entity';
import { Table } from '../table/entities/table.entity';
import { Users, UserStatus } from '../users/entities/user.schema';
import {
  AssistanceRequest,
  AssistanceRequestStatus,
} from '../assistance/entities/assistance-request.entity';

@Controller('api/manager')
@UseGuards(AdminGuard)
export class ManagerController {
  constructor(
    @InjectRepository(Order)
    private readonly orderRepository: Repository<Order>,
    @InjectRepository(Table)
    private readonly tableRepository: Repository<Table>,
    @InjectRepository(Users)
    private readonly usersRepository: Repository<Users>,
    @InjectRepository(AssistanceRequest)
    private readonly assistanceRepository: Repository<AssistanceRequest>,
  ) {}

  @Get('dashboard')
  async getDashboardMetrics(@CurrentUser() user: AuthUser) {
    const role = user.role?.toUpperCase();
    if (!['ADMIN', 'MANAGER', 'SUPER_ADMIN'].includes(role)) {
      throw new ForbiddenException(
        'Only managers or admins can access dashboard metrics',
      );
    }

    if (!user.restaurantId) {
      throw new ForbiddenException('Restaurant context is required');
    }

    const restaurantId = user.restaurantId;
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [
      todayOrders,
      activeOrdersCount,
      tables,
      activeStaffCount,
      pendingAssistanceCount,
      recentOrders,
    ] = await Promise.all([
      this.orderRepository.find({
        where: {
          restaurantId,
          isDeleted: false,
          createdAt: MoreThanOrEqual(startOfToday),
        },
        select: ['id', 'total', 'finalTotal', 'isPaid', 'status'],
      }),
      this.orderRepository.count({
        where: {
          restaurantId,
          isDeleted: false,
          status: In([
            OrderStatus.PENDING_ACCEPTANCE,
            OrderStatus.ACCEPTED,
            OrderStatus.RECEIVED,
            OrderStatus.PREPARING,
            OrderStatus.READY,
          ]),
        },
      }),
      this.tableRepository.find({
        where: { restaurantId },
        select: ['id', 'occupancyStatus', 'status'],
      }),
      this.usersRepository.count({
        where: {
          restaurantId,
          status: UserStatus.ACTIVE,
        },
      }),
      this.assistanceRepository.count({
        where: {
          restaurantId,
          status: In([
            AssistanceRequestStatus.PENDING,
            AssistanceRequestStatus.ACKNOWLEDGED,
          ]),
        },
      }),
      this.orderRepository.find({
        where: { restaurantId, isDeleted: false },
        order: { createdAt: 'DESC' },
        take: 5,
        select: [
          'id',
          'orderId',
          'tableNumber',
          'guestName',
          'status',
          'total',
          'finalTotal',
          'isPaid',
          'createdAt',
        ],
      }),
    ]);

    const todayRevenue = todayOrders
      .filter((o) => o.isPaid || o.status === OrderStatus.COMPLETED)
      .reduce((sum, o) => {
        const amount =
          o.finalTotal !== null && o.finalTotal !== undefined
            ? o.finalTotal
            : o.total || 0;
        return sum + Number(amount);
      }, 0);

    const totalTables = tables.length;
    const occupiedTables = tables.filter(
      (t) => t.occupancyStatus === 'occupied',
    ).length;

    return {
      success: true,
      data: {
        role,
        todayRevenue: Number(todayRevenue.toFixed(2)),
        todayOrdersCount: todayOrders.length,
        activeOrdersCount,
        pendingAssistanceCount,
        activeStaffCount,
        tables: {
          total: totalTables,
          occupied: occupiedTables,
          available: Math.max(0, totalTables - occupiedTables),
        },
        recentOrders: recentOrders.map((o) => ({
          id: o.id,
          orderId: o.orderId,
          tableNumber: o.tableNumber,
          guestName: o.guestName,
          status: o.status,
          total: Number(
            o.finalTotal !== null && o.finalTotal !== undefined
              ? o.finalTotal
              : o.total || 0,
          ),
          isPaid: o.isPaid,
          createdAt: o.createdAt,
        })),
      },
    };
  }
}
