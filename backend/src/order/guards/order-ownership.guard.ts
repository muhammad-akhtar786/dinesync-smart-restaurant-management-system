import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { TableService } from '../../table/table.service';
import {
  AuthenticatedOrderRequest,
  ORDER_ACCESS_KEY,
  OrderAccessOptions,
  OrderAuthContext,
  TableSession,
} from '../decorators/order-access.decorator';
import { Order } from '../entities/order.entity';
import { OrderService } from '../order.service';

@Injectable()
export class OrderOwnershipGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly orderService: OrderService,
    private readonly tableService: TableService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const options =
      this.reflector.getAllAndOverride<OrderAccessOptions>(ORDER_ACCESS_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? {};

    const request = context
      .switchToHttp()
      .getRequest<AuthenticatedOrderRequest>();
    const orderAuth = request.orderAuth;

    if (!orderAuth) {
      throw new UnauthorizedException('Authentication required');
    }

    const mode = options.ownership ?? 'none';

    switch (mode) {
      case 'none':
        return true;

      case 'staff-restaurant':
        this.assertStaffRestaurantScope(orderAuth);
        return true;

      case 'create':
        return this.checkCreateOwnership(request, orderAuth);

      case 'order-by-id': {
        const numericId = Number(request.params.id);
        if (!Number.isInteger(numericId) || numericId <= 0) {
          throw new BadRequestException('Invalid order id');
        }
        const order = await this.orderService.findById(numericId);
        this.assertOrderOwnership(order, orderAuth, request.tableSession);
        return true;
      }

      case 'order-by-orderId': {
        const order = await this.orderService.findByOrderId(
          String(request.params.orderId),
        );
        this.assertOrderOwnership(order, orderAuth, request.tableSession);
        return true;
      }

      case 'table':
        return this.checkTableOwnership(
          String(request.params.tableId),
          orderAuth,
          request.tableSession,
        );

      case 'customer':
        this.assertCustomerOwnership(
          String(request.params.customerId),
          orderAuth,
        );
        return true;
    }
  }

  private isSuperAdmin(orderAuth: OrderAuthContext): boolean {
    return (
      orderAuth.type === 'staff' &&
      orderAuth.user.role?.toUpperCase() === 'SUPER_ADMIN'
    );
  }

  private assertStaffRestaurantScope(orderAuth: OrderAuthContext): void {
    if (orderAuth.type !== 'staff') {
      throw new ForbiddenException('Staff access required');
    }
    if (!this.isSuperAdmin(orderAuth) && !orderAuth.user.restaurantId) {
      throw new ForbiddenException(
        'Staff account is not assigned to a restaurant',
      );
    }
  }

  private async checkCreateOwnership(
    request: AuthenticatedOrderRequest,
    orderAuth: OrderAuthContext,
  ): Promise<boolean> {
    const body = (request.body ?? {}) as Record<string, unknown>;
    const tableId =
      typeof body.table_id === 'string' && body.table_id.length > 0
        ? body.table_id
        : undefined;
    const customerId =
      typeof body.customer_id === 'string' && body.customer_id.length > 0
        ? body.customer_id
        : undefined;

    if (orderAuth.type === 'staff') {
      this.assertStaffRestaurantScope(orderAuth);
      if (!this.isSuperAdmin(orderAuth) && tableId) {
        const table = await this.tableService.findOne(tableId);
        if (table.restaurantId !== orderAuth.user.restaurantId) {
          throw new ForbiddenException(
            'Cannot create order for a table in another restaurant',
          );
        }
      }
      return true;
    }

    if (orderAuth.type === 'customer') {
      if (customerId && customerId !== orderAuth.user.userId) {
        throw new ForbiddenException(
          'Cannot create order for another customer',
        );
      }
      body.customer_id = orderAuth.user.userId;

      if (request.tableSession) {
        if (tableId && tableId !== request.tableSession.tableId) {
          throw new ForbiddenException(
            'Table token does not match requested table_id',
          );
        }
        if (!tableId) {
          body.table_id = request.tableSession.tableId;
        }
      }
      return true;
    }

    // Guest session
    if (customerId) {
      throw new ForbiddenException(
        'Guests cannot assign customer_id to an order',
      );
    }
    if (tableId && tableId !== orderAuth.tableSession.tableId) {
      throw new ForbiddenException(
        'Table token does not match requested table_id',
      );
    }
    if (!tableId) {
      body.table_id = orderAuth.tableSession.tableId;
    }
    return true;
  }

  private assertOrderOwnership(
    order: Order,
    orderAuth: OrderAuthContext,
    tableSession?: TableSession,
  ): void {
    if (orderAuth.type === 'staff') {
      if (this.isSuperAdmin(orderAuth)) {
        return;
      }
      if (
        !orderAuth.user.restaurantId ||
        order.restaurantId !== orderAuth.user.restaurantId
      ) {
        throw new ForbiddenException(
          'Access denied: order belongs to another restaurant',
        );
      }
      return;
    }

    if (orderAuth.type === 'customer') {
      const ownsAsCustomer = order.customer_id === orderAuth.user.userId;
      const ownsAsGuestTableSession =
        order.customer_id === null &&
        Boolean(tableSession && order.table_id === tableSession.tableId);

      if (!ownsAsCustomer && !ownsAsGuestTableSession) {
        throw new ForbiddenException(
          'Access denied: you do not own this order',
        );
      }
      return;
    }

    // Guest table session can only access guest orders (no customer_id) on its table
    if (
      order.customer_id !== null ||
      order.table_id !== orderAuth.tableSession.tableId
    ) {
      throw new ForbiddenException(
        'Access denied: order does not belong to your table session',
      );
    }
  }

  private async checkTableOwnership(
    tableId: string,
    orderAuth: OrderAuthContext,
    tableSession?: TableSession,
  ): Promise<boolean> {
    if (orderAuth.type === 'staff') {
      this.assertStaffRestaurantScope(orderAuth);
      if (this.isSuperAdmin(orderAuth)) {
        return true;
      }
      const table = await this.tableService.findOne(tableId);
      if (table.restaurantId !== orderAuth.user.restaurantId) {
        throw new ForbiddenException(
          'Access denied: table belongs to another restaurant',
        );
      }
      return true;
    }

    const activeTableId =
      orderAuth.type === 'guest'
        ? orderAuth.tableSession.tableId
        : tableSession?.tableId;

    if (!activeTableId || activeTableId !== tableId) {
      throw new ForbiddenException(
        'Access denied: valid table token required for this table',
      );
    }
    return true;
  }

  private assertCustomerOwnership(
    customerId: string,
    orderAuth: OrderAuthContext,
  ): void {
    if (orderAuth.type === 'staff') {
      this.assertStaffRestaurantScope(orderAuth);
      return;
    }

    if (orderAuth.type === 'customer') {
      if (orderAuth.user.userId !== customerId) {
        throw new ForbiddenException(
          'Access denied: cannot access another customer orders',
        );
      }
      return;
    }

    throw new ForbiddenException('Guests cannot access customer order records');
  }
}
