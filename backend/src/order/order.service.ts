import {
  Injectable,
  Inject,
  NotFoundException,
  ConflictException,
  ForbiddenException,
  BadRequestException,
  Logger,
  Optional,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Not, IsNull } from 'typeorm';
import { Order, OrderStatus, VALID_ORDER_TRANSITIONS } from '../order/entities/order.entity';
import { Table } from '../table/entities/table.entity';
import { MenuItem } from '../menu/entities/menu-item.entity';
import { CreateOrderDto } from './dto/create-order.dto';
import { UpdateOrderDto } from './dto/update-order.dto';
import { OrderGateway } from './order.gateway';
import { NotificationsService } from '../notifications/notifications.service';
import { CustomerNotificationType } from '../notifications/entities/customer-notification.entity';

@Injectable()
export class OrderService {
  private readonly logger = new Logger(OrderService.name);

  constructor(
    @InjectRepository(Order)
    private readonly orderRepository: Repository<Order>,
    @InjectRepository(Table)
    private readonly tableRepository: Repository<Table>,
    @InjectRepository(MenuItem)
    private readonly menuItemRepository: Repository<MenuItem>,
    @Inject(forwardRef(() => OrderGateway))
    private readonly orderGateway: OrderGateway,
    @Optional()
    private readonly notificationsService?: NotificationsService,
  ) {}

  private async notifyCustomerOrder(
    order: Order,
    type: CustomerNotificationType,
    title: string,
    message: string,
  ): Promise<void> {
    if (!this.notificationsService || !order.restaurantId) {
      return;
    }
    try {
      await this.notificationsService.createNotification({
        customerId: order.customer_id,
        tableId: order.table_id,
        restaurantId: order.restaurantId,
        orderId: order.orderId,
        type,
        title,
        message,
      });
    } catch (error) {
      this.logger.warn(
        `Failed to persist customer notification for order ${order.orderId}: ${
          error instanceof Error ? error.message : 'Unknown error'
        }`,
      );
    }
  }

  async create(
    createOrderDto: CreateOrderDto,
    fallbackRestaurantId?: string,
  ): Promise<Order> {
    // Get table to find assigned waiter and restaurantId
    let assignedWaiterId: string | null = null;
    let restaurantId: string | null = fallbackRestaurantId ?? null;
    if (createOrderDto.table_id) {
      const table = await this.tableRepository.findOne({
        where: { id: createOrderDto.table_id },
      });
      assignedWaiterId = table?.waiter_id || null;
      restaurantId = table?.restaurantId || fallbackRestaurantId || null;

      this.logger.log(
        `[OrderService] Found table: ${JSON.stringify({
          tableId: createOrderDto.table_id,
          restaurantId,
          tableNumber: table?.tableNumber,
        })}`,
      );
    } else {
      this.logger.log('[OrderService] No table_id provided in order creation');
    }

    // Enrich items with prep time and calculate max prep time
    let maxPrepTimeMinutes = 0;

    // Batch fetch all menu items in one query instead of a loop
    const menuItemIds = createOrderDto.items.map((i) => i.menuItemId);
    const menuItems = await this.menuItemRepository.find({
      where: { id: In(menuItemIds) },
      select: ['id', 'prepTimeMinutes'],
    });

    const menuItemMap = new Map(menuItems.map((item) => [item.id, item]));

    const enrichedItems = createOrderDto.items.map((item) => {
      const menuItem = menuItemMap.get(item.menuItemId);
      const prepTime = menuItem?.prepTimeMinutes || 0;
      if (prepTime > maxPrepTimeMinutes) {
        maxPrepTimeMinutes = prepTime;
      }
      return {
        ...item,
        prepTimeMinutes: prepTime,
      };
    });

    // Create order with ONLY fields we want, explicitly ignore status from DTO
    const order = this.orderRepository.create({
      orderId: createOrderDto.orderId,
      table_id: createOrderDto.table_id,
      restaurantId, // Store restaurant ID for socket filtering
      maxPrepTimeMinutes, // Store max prep time for kitchen highlighting
      tableNumber: createOrderDto.tableNumber,
      guestName: createOrderDto.guestName,
      items: enrichedItems,
      specialRequests: createOrderDto.specialRequests,
      subtotal: createOrderDto.subtotal,
      tax: createOrderDto.tax,
      total: createOrderDto.total,
      customer_id: createOrderDto.customer_id,
      status: OrderStatus.PENDING_ACCEPTANCE, // Always set to PENDING_ACCEPTANCE
      waiter_id: assignedWaiterId,
      isDeleted: false,
      isPaid: createOrderDto.isPaid || false,
      lastItemAddedAt: new Date(), // Track when items were last added
    });

    const savedOrder = await this.orderRepository.save(order);

    this.logger.log(
      `[OrderService] Order saved: ${JSON.stringify({
        orderId: savedOrder.orderId,
        restaurantId: savedOrder.restaurantId,
        status: savedOrder.status,
      })}`,
    );

    // Broadcast new order to all connected waiters (with restaurant filtering)
    void this.orderGateway.broadcastNewOrder(savedOrder);

    return savedOrder;
  }

  async findByOrderId(orderId: string): Promise<Order> {
    const order = await this.orderRepository.findOne({
      where: { orderId, isDeleted: false },
    });

    if (!order) {
      throw new NotFoundException(`Order with orderId ${orderId} not found`);
    }

    return order;
  }

  async findById(id: number): Promise<Order> {
    const order = await this.orderRepository.findOne({
      where: { id, isDeleted: false },
    });

    if (!order) {
      throw new NotFoundException(`Order with id ${id} not found`);
    }

    return order;
  }

  async findByTableId(tableId: string): Promise<Order[]> {
    return this.orderRepository.find({
      where: { table_id: tableId, isDeleted: false },
      order: { createdAt: 'DESC' },
    });
  }

  async findByCustomerId(
    customerId: string,
    restaurantId?: string,
  ): Promise<Order[]> {
    return this.orderRepository.find({
      where: {
        customer_id: customerId,
        isDeleted: false,
        isPaid: true,
        ...(restaurantId ? { restaurantId } : {}),
      },
      order: { createdAt: 'DESC' },
    });
  }

  async findActiveOrderByTableId(tableId: string): Promise<Order | null> {
    return this.orderRepository.findOne({
      where: {
        table_id: tableId,
        isPaid: false,
        isDeleted: false,
        status: In([
          OrderStatus.RECEIVED,
          OrderStatus.PREPARING,
          OrderStatus.READY,
        ]),
      },
      order: { createdAt: 'DESC' },
    });
  }

  async update(id: number, updateOrderDto: UpdateOrderDto): Promise<Order> {
    const order = await this.findById(id);

    Object.assign(order, updateOrderDto);

    return this.orderRepository.save(order);
  }

  async updateByOrderId(
    orderId: string,
    updateOrderDto: UpdateOrderDto,
  ): Promise<Order> {
    const order = await this.findByOrderId(orderId);

    Object.assign(order, updateOrderDto);

    return this.orderRepository.save(order);
  }

  async updateStatus(id: number, status: OrderStatus): Promise<Order> {
    const order = await this.findById(id);
    if (order.status !== status) {
      const allowed = VALID_ORDER_TRANSITIONS[order.status] || [];
      if (!allowed.includes(status)) {
        throw new BadRequestException(
          `Invalid order status transition from ${order.status} to ${status}`,
        );
      }
    }
    order.status = status;
    order.updatedAt = new Date();

    return this.orderRepository.save(order);
  }

  async markAsPaid(id: number): Promise<Order> {
    const order = await this.findById(id);
    order.isPaid = true;
    order.paidAt = new Date().toISOString();
    order.updatedAt = new Date();

    // Auto apply 10% discount if total > 100
    if (Number(order.total) > 100) {
      order.discountPercentage = 10;
      order.discountAmount = Number(order.total) * 0.1;
      order.finalTotal = Number(order.total) - order.discountAmount;
    } else {
      order.discountPercentage = 0;
      order.discountAmount = 0;
      order.finalTotal = Number(order.total);
    }

    order.paymentMethod = 'vnpay';

    // Ensure billRequestedAt is set so it doesn't disappear from waiter view immediately
    if (!order.billRequestedAt) {
      order.billRequestedAt = new Date().toISOString();
    }

    const savedOrder = await this.orderRepository.save(order);

    // Notify staff through WebSocket
    this.orderGateway.broadcastOrderUpdate(order.orderId, savedOrder);

    return savedOrder;
  }

  async markAsPaidByOrderId(
    orderId: string,
    paymentData?: {
      paymentMethod?: string;
      discountPercentage?: number;
      discountAmount?: number;
      finalTotal?: number;
      amountTendered?: number;
    },
    restaurantId?: string,
  ): Promise<Order> {
    const order = await this.findByOrderId(orderId);
    if (restaurantId && order.restaurantId !== restaurantId) {
      throw new ForbiddenException(
        'You do not have access to reconcile payment for another restaurant',
      );
    }

    if (order.isPaid) {
      throw new ConflictException('Order is already paid');
    }

    const baseTotal = Number(order.total) || 0;
    let discountPercentage = 0;
    let discountAmount = 0;

    if (paymentData?.discountPercentage && paymentData.discountPercentage > 0) {
      discountPercentage = Math.min(100, Number(paymentData.discountPercentage));
      discountAmount = Number(((baseTotal * discountPercentage) / 100).toFixed(2));
    } else if (paymentData?.discountAmount && paymentData.discountAmount > 0) {
      discountAmount = Math.min(baseTotal, Number(paymentData.discountAmount));
    } else if (baseTotal > 100) {
      discountPercentage = 10;
      discountAmount = Number((baseTotal * 0.1).toFixed(2));
    }

    const computedFinalTotal = Number(
      Math.max(0, baseTotal - discountAmount).toFixed(2),
    );

    if (
      paymentData?.amountTendered !== undefined &&
      Number(paymentData.amountTendered) < computedFinalTotal
    ) {
      throw new BadRequestException(
        'Amount tendered is less than the final total due',
      );
    }

    order.isPaid = true;
    order.status = OrderStatus.COMPLETED;
    order.paidAt = new Date().toISOString();
    order.updatedAt = new Date();
    order.discountPercentage = discountPercentage;
    order.discountAmount = discountAmount;
    order.finalTotal =
      paymentData?.finalTotal !== undefined
        ? Number(paymentData.finalTotal)
        : computedFinalTotal;
    order.paymentMethod = paymentData?.paymentMethod || 'cash';
    if (!order.invoiceNumber) {
      order.invoiceNumber = `INV-${Date.now()}-${order.id}`;
    }

    // Ensure billRequestedAt is set so it doesn't disappear from waiter view immediately
    if (!order.billRequestedAt) {
      order.billRequestedAt = new Date().toISOString();
    }

    const savedOrder = await this.orderRepository.save(order);

    // Notify staff through WebSocket
    this.orderGateway.broadcastOrderUpdate(orderId, savedOrder);

    await this.notifyCustomerOrder(
      savedOrder,
      CustomerNotificationType.ORDER_PAID,
      'Payment Completed',
      `Payment for order ${savedOrder.orderId} (${savedOrder.invoiceNumber}) has been completed.`,
    );

    return savedOrder;
  }

  async getOrderInvoice(orderId: string, restaurantId?: string) {
    const order = await this.findByOrderId(orderId);
    if (restaurantId && order.restaurantId !== restaurantId) {
      throw new ForbiddenException(
        'You do not have access to view invoice for another restaurant',
      );
    }

    const baseTotal = Number(order.total) || 0;
    const subtotal = Number(order.subtotal) || 0;
    const tax = Number(order.tax) || 0;
    const discountPercentage =
      Number(order.discountPercentage) || (baseTotal > 100 ? 10 : 0);
    const discountAmount =
      Number(order.discountAmount) ||
      (discountPercentage > 0
        ? Number(((baseTotal * discountPercentage) / 100).toFixed(2))
        : 0);
    const finalTotal =
      order.finalTotal !== null && order.finalTotal !== undefined
        ? Number(order.finalTotal)
        : Number(Math.max(0, baseTotal - discountAmount).toFixed(2));

    return {
      invoiceNumber: order.invoiceNumber || `INV-PREVIEW-${order.id}`,
      orderId: order.orderId,
      tableNumber: order.tableNumber,
      paymentStatus: order.isPaid ? 'PAID' : 'UNPAID',
      isPaid: order.isPaid,
      paymentMethod: order.paymentMethod || null,
      paidAt: order.paidAt,
      subtotal,
      tax,
      baseTotal,
      discountPercentage,
      discountAmount,
      finalTotal,
      items: order.items,
    };
  }

  async reconcileTableBilling(
    orderIds: string[],
    paymentData: {
      paymentMethod: string;
      amountTendered?: number;
      discountPercentage?: number;
    },
    restaurantId?: string,
  ) {
    if (!orderIds || orderIds.length === 0) {
      throw new BadRequestException('At least one orderId is required');
    }

    const orders = await Promise.all(
      orderIds.map((id) => this.findByOrderId(id)),
    );

    for (const order of orders) {
      if (restaurantId && order.restaurantId !== restaurantId) {
        throw new ForbiddenException(
          'Cannot reconcile orders belonging to another restaurant',
        );
      }
      if (order.isPaid) {
        throw new ConflictException(`Order ${order.orderId} is already paid`);
      }
    }

    const combinedBaseTotal = orders.reduce(
      (sum, o) => sum + (Number(o.total) || 0),
      0,
    );
    const discountPercentage =
      paymentData.discountPercentage !== undefined
        ? Math.min(100, Math.max(0, Number(paymentData.discountPercentage)))
        : combinedBaseTotal > 100
          ? 10
          : 0;

    const totalDiscount = Number(
      ((combinedBaseTotal * discountPercentage) / 100).toFixed(2),
    );
    const combinedFinalTotal = Number(
      Math.max(0, combinedBaseTotal - totalDiscount).toFixed(2),
    );

    if (
      paymentData.amountTendered !== undefined &&
      Number(paymentData.amountTendered) < combinedFinalTotal
    ) {
      throw new BadRequestException(
        'Amount tendered is less than the combined total due',
      );
    }

    const sharedInvoiceNumber = `INV-${Date.now()}`;
    const updatedOrders: Order[] = [];

    for (const order of orders) {
      const orderTotal = Number(order.total) || 0;
      const orderDiscount = Number(
        ((orderTotal * discountPercentage) / 100).toFixed(2),
      );
      const orderFinal = Number(
        Math.max(0, orderTotal - orderDiscount).toFixed(2),
      );

      order.isPaid = true;
      order.status = OrderStatus.COMPLETED;
      order.paidAt = new Date().toISOString();
      order.updatedAt = new Date();
      order.paymentMethod = paymentData.paymentMethod || 'cash';
      order.discountPercentage = discountPercentage;
      order.discountAmount = orderDiscount;
      order.finalTotal = orderFinal;
      order.invoiceNumber = sharedInvoiceNumber;
      if (!order.billRequestedAt) {
        order.billRequestedAt = new Date().toISOString();
      }

      const saved = await this.orderRepository.save(order);
      this.orderGateway.broadcastOrderUpdate(saved.orderId, saved);
      updatedOrders.push(saved);
    }

    const changeDue =
      paymentData.amountTendered !== undefined
        ? Number(
            (Number(paymentData.amountTendered) - combinedFinalTotal).toFixed(2),
          )
        : 0;

    return {
      invoiceNumber: sharedInvoiceNumber,
      paymentStatus: 'PAID',
      paymentMethod: paymentData.paymentMethod || 'cash',
      baseTotal: Number(combinedBaseTotal.toFixed(2)),
      discountPercentage,
      discountAmount: totalDiscount,
      finalTotal: combinedFinalTotal,
      amountTendered:
        paymentData.amountTendered !== undefined
          ? Number(paymentData.amountTendered)
          : combinedFinalTotal,
      changeDue,
      orders: updatedOrders,
    };
  }

  async requestBill(id: number): Promise<Order> {
    const order = await this.findById(id);
    order.billRequestedAt = new Date().toISOString();
    order.updatedAt = new Date();

    return this.orderRepository.save(order);
  }

  async requestBillByOrderId(orderId: string): Promise<Order> {
    const order = await this.findByOrderId(orderId);
    order.billRequestedAt = new Date().toISOString();
    order.updatedAt = new Date();

    const savedOrder = await this.orderRepository.save(order);

    // Notify staff through WebSocket
    this.orderGateway.broadcastOrderUpdate(orderId, savedOrder);

    return savedOrder;
  }

  async delete(id: number): Promise<void> {
    const order = await this.findById(id);
    order.isDeleted = true;

    await this.orderRepository.save(order);
  }

  async deleteByOrderId(orderId: string): Promise<void> {
    const order = await this.findByOrderId(orderId);
    order.isDeleted = true;

    await this.orderRepository.save(order);
  }

  async getOrderHistory(
    customerId: string,
    restaurantId?: string,
  ): Promise<Order[]> {
    return this.orderRepository.find({
      where: {
        customer_id: customerId,
        isPaid: true,
        isDeleted: false,
        ...(restaurantId ? { restaurantId } : {}),
      },
      order: { paidAt: 'DESC' },
    });
  }

  async getAllOrders(
    skip: number = 0,
    take: number = 10,
    restaurantId?: string,
  ): Promise<Order[]> {
    return this.orderRepository.find({
      where: {
        isDeleted: false,
        ...(restaurantId ? { restaurantId } : {}),
      },
      order: { createdAt: 'DESC' },
      skip,
      take,
    });
  }

  async getTotalRevenue(restaurantId?: string): Promise<number> {
    const queryBuilder = this.orderRepository
      .createQueryBuilder('order')
      .select('SUM(order.total)', 'total')
      .where('order.isDeleted = :isDeleted', { isDeleted: false })
      .andWhere('order.isPaid = :isPaid', { isPaid: true });

    if (restaurantId) {
      queryBuilder.andWhere('order.restaurantId = :restaurantId', {
        restaurantId,
      });
    }

    const result = await queryBuilder.getRawOne<{ total: string | null }>();

    return parseFloat(result?.total || '0');
  }

  // ============================================
  // Waiter-specific methods
  // ============================================

  /**
   * Get active orders for a waiter (PENDING_ACCEPTANCE orders not yet accepted, OR orders accepted by this waiter that are in kitchen)
   */
  async getMyActiveOrders(
    waiterId: string,
    restaurantId: string,
    selectFields?: (keyof Order)[],
  ): Promise<Order[]> {
    return this.orderRepository.find({
      select: selectFields,
      where: [
        {
          status: OrderStatus.PENDING_ACCEPTANCE,
          isDeleted: false,
          waiter_id: null, // Only show orders not yet accepted by anyone
          restaurantId: restaurantId,
        },
        {
          status: In([
            OrderStatus.RECEIVED,
            OrderStatus.PREPARING,
            OrderStatus.READY,
            OrderStatus.SERVED,
          ]),
          isDeleted: false,
          waiter_id: waiterId, // Orders specifically assigned to this waiter
          restaurantId: restaurantId,
          isPaid: false,
        },
        {
          status: In([
            OrderStatus.RECEIVED,
            OrderStatus.PREPARING,
            OrderStatus.READY,
            OrderStatus.SERVED,
            OrderStatus.COMPLETED,
          ]),
          isDeleted: false,
          waiter_id: waiterId,
          restaurantId: restaurantId,
          isPaid: true,
          billRequestedAt: Not(IsNull()), // Always show paid orders if a bill was requested
        },
      ],
      order: { createdAt: 'ASC' },
    });
  }

  /**
   * Get pending orders for a waiter (legacy method, currently kept for compatibility)
   */
  async getMyPendingOrders(
    restaurantId: string,
    waiterId?: string,
  ): Promise<Order[]> {
    const baseWhere = {
      status: OrderStatus.PENDING_ACCEPTANCE,
      isDeleted: false,
      restaurantId,
    };

    return this.orderRepository.find({
      where: waiterId
        ? [
            { ...baseWhere, waiter_id: IsNull() },
            { ...baseWhere, waiter_id: waiterId },
          ]
        : baseWhere,
      order: { createdAt: 'ASC' },
    });
  }

  /**
   * Get count of active orders for a waiter
   */
  async getMyActiveOrdersCount(
    waiterId: string,
    restaurantId: string,
  ): Promise<{
    count: number;
    oldestOrderMinutes: number | null;
  }> {
    const orders = await this.getMyActiveOrders(waiterId, restaurantId, [
      'id',
      'createdAt',
    ]);
    const count = orders.length;

    let oldestOrderMinutes: number | null = null;
    if (orders.length > 0) {
      const oldestOrder = orders[0];
      const createdTime =
        oldestOrder.createdAt instanceof Date
          ? oldestOrder.createdAt.getTime()
          : new Date(oldestOrder.createdAt).getTime();
      oldestOrderMinutes = Math.floor((Date.now() - createdTime) / 60000);
    }

    return { count, oldestOrderMinutes };
  }

  /**
   * Get count of pending orders for a waiter
   */
  async getMyPendingOrdersCount(restaurantId: string): Promise<{
    count: number;
    oldestOrderMinutes: number | null;
  }> {
    const orders = await this.getMyPendingOrders(restaurantId);
    const count = orders.length;

    let oldestOrderMinutes: number | null = null;
    if (orders.length > 0) {
      const oldestOrder = orders[0]; // Already sorted by createdAt ASC
      // Handle both Date objects and numeric timestamps
      const createdTime =
        oldestOrder.createdAt instanceof Date
          ? oldestOrder.createdAt.getTime()
          : new Date(oldestOrder.createdAt).getTime();
      oldestOrderMinutes = Math.floor((Date.now() - createdTime) / 60000);
    }

    return { count, oldestOrderMinutes };
  }

  /**
   * Mark an order as served (delivered to table)
   */
  async markAsServed(orderId: string, waiterId: string): Promise<Order> {
    const order = await this.orderRepository.findOne({
      where: { orderId, isDeleted: false },
    });

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    if (order.status !== OrderStatus.READY) {
      throw new ConflictException('Order must be in ready status to be served');
    }

    if (order.waiter_id !== waiterId) {
      throw new ConflictException('You are not assigned to this order');
    }

    const previousStatus = order.status;
    order.status = OrderStatus.SERVED;
    order.servedAt = new Date();
    order.updatedAt = new Date();

    const updatedOrder = await this.orderRepository.save(order);

    // Emit WebSocket event for status progression
    this.orderGateway.broadcastStatusProgression(
      orderId,
      updatedOrder,
      previousStatus,
      updatedOrder.status,
    );

    await this.notifyCustomerOrder(
      updatedOrder,
      CustomerNotificationType.ORDER_SERVED,
      'Order Served',
      `Order ${updatedOrder.orderId} has been served to Table ${updatedOrder.tableNumber || ''}.`.trim(),
    );

    return updatedOrder;
  }

  /**
   * Accept order and send to kitchen - directly move to RECEIVED status
   */
  async acceptOrder(
    orderId: string,
    waiterId: string,
    version: number,
  ): Promise<Order> {
    const order = await this.orderRepository.findOne({
      where: { orderId, isDeleted: false },
    });

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    if (order.status !== OrderStatus.PENDING_ACCEPTANCE) {
      throw new ConflictException('Order is not pending acceptance');
    }

    // Check version for optimistic locking
    if (order.version !== version) {
      throw new ConflictException(
        'Order has been modified by another user. Please refresh and try again.',
      );
    }

    const previousStatus = order.status;

    // Accept order: assign to waiter AND send directly to kitchen
    order.waiter_id = waiterId;
    order.acceptedAt = new Date();
    order.status = OrderStatus.RECEIVED; // Send directly to kitchen
    order.sentToKitchenAt = new Date();
    order.kitchenReceivedAt = new Date();

    try {
      const updatedOrder = await this.orderRepository.save(order);

      // Emit WebSocket event for status progression
      this.orderGateway.broadcastStatusProgression(
        orderId,
        updatedOrder,
        previousStatus,
        updatedOrder.status,
      );

      await this.notifyCustomerOrder(
        updatedOrder,
        CustomerNotificationType.ORDER_ACCEPTED,
        'Order Accepted',
        `Your order ${updatedOrder.orderId} was accepted and sent to the kitchen.`,
      );

      return updatedOrder;
    } catch {
      // TypeORM will throw OptimisticLockVersionMismatchError
      throw new ConflictException(
        'Order has been modified by another user. Please refresh and try again.',
      );
    }
  } /**
   * Reject order
   */
  async rejectOrder(
    orderId: string,
    waiterId: string,
    reason: string,
  ): Promise<Order> {
    const order = await this.orderRepository.findOne({
      where: { orderId, isDeleted: false },
    });

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    if (order.status !== OrderStatus.PENDING_ACCEPTANCE) {
      throw new ConflictException('Order is not pending acceptance');
    }

    order.status = OrderStatus.REJECTED;
    order.waiter_id = waiterId;
    order.rejectedAt = new Date();
    order.rejectionReason = reason;

    const updatedOrder = await this.orderRepository.save(order);

    // Emit WebSocket event
    this.orderGateway.broadcastOrderRejected(orderId, updatedOrder, reason);

    await this.notifyCustomerOrder(
      updatedOrder,
      CustomerNotificationType.ORDER_REJECTED,
      'Order Rejected',
      `Your order ${updatedOrder.orderId} was rejected${reason ? `: ${reason}` : '.'}`,
    );

    return updatedOrder;
  }

  /**
   * Send order to kitchen
   */
  async sendToKitchen(orderId: string, waiterId: string): Promise<Order> {
    const order = await this.orderRepository.findOne({
      where: { orderId, isDeleted: false },
    });

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    if (order.status !== OrderStatus.PENDING_ACCEPTANCE) {
      throw new ConflictException(
        'Order must be in pending acceptance status before sending to kitchen',
      );
    }

    if (order.waiter_id !== waiterId) {
      throw new ConflictException('You are not assigned to this order');
    }

    const previousStatus = order.status;
    // Transition: PENDING_ACCEPTANCE -> RECEIVED (sent directly to kitchen)
    order.status = OrderStatus.RECEIVED;
    order.sentToKitchenAt = new Date();
    order.kitchenReceivedAt = new Date();

    const updatedOrder = await this.orderRepository.save(order);

    // Emit WebSocket event for status progression
    this.orderGateway.broadcastStatusProgression(
      orderId,
      updatedOrder,
      previousStatus,
      updatedOrder.status,
    );

    return updatedOrder;
  }

  // ============================================
  // Kitchen-specific methods
  // ============================================

  /**
   * Get all orders for kitchen display (RECEIVED, PREPARING, READY statuses)
   */
  async getKitchenOrders(restaurantId: string): Promise<Order[]> {
    return this.orderRepository.find({
      where: {
        status: In([
          OrderStatus.RECEIVED,
          OrderStatus.PREPARING,
          OrderStatus.READY,
        ]),
        isDeleted: false,
        restaurantId: restaurantId,
      },
      order: { sentToKitchenAt: 'ASC' },
    });
  }

  /**
   * Update kitchen status (move between columns)
   */
  async updateKitchenStatus(
    orderId: string,
    newStatus: 'received' | 'preparing' | 'ready',
    restaurantId?: string,
  ): Promise<Order> {
    if (!restaurantId) {
      throw new ForbiddenException('Restaurant context is required');
    }

    const order = await this.orderRepository.findOne({
      where: { orderId, isDeleted: false },
    });

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    if (order.restaurantId !== restaurantId) {
      throw new ForbiddenException(
        'You do not have access to update orders for another restaurant',
      );
    }

    const previousStatus = order.status;
    const statusMap: Record<string, OrderStatus> = {
      received: OrderStatus.RECEIVED,
      preparing: OrderStatus.PREPARING,
      ready: OrderStatus.READY,
    };

    order.status = statusMap[newStatus];
    order.updatedAt = new Date();

    // Track timestamps for each status
    if (newStatus === 'received' && !order.kitchenReceivedAt) {
      order.kitchenReceivedAt = new Date();
    } else if (newStatus === 'preparing' && !order.kitchenPreparingAt) {
      order.kitchenPreparingAt = new Date();
    } else if (newStatus === 'ready' && !order.kitchenReadyAt) {
      order.kitchenReadyAt = new Date();
    }

    const updatedOrder = await this.orderRepository.save(order);

    // Emit WebSocket event for status progression
    this.orderGateway.broadcastStatusProgression(
      orderId,
      updatedOrder,
      previousStatus,
      updatedOrder.status,
    );

    if (newStatus === 'preparing') {
      await this.notifyCustomerOrder(
        updatedOrder,
        CustomerNotificationType.ORDER_PREPARING,
        'Order Preparing',
        `The kitchen is now preparing your order ${updatedOrder.orderId}.`,
      );
    } else if (newStatus === 'ready') {
      await this.notifyCustomerOrder(
        updatedOrder,
        CustomerNotificationType.ORDER_READY,
        'Order Ready',
        `Your order ${updatedOrder.orderId} is ready to be served!`,
      );
    }

    return updatedOrder;
  }
}
