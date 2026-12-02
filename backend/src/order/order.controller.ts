import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  Req,
  UseGuards,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { OrderService } from './order.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { UpdateOrderDto } from './dto/update-order.dto';
import { OrderAuthGuard } from './guards/order-auth.guard';
import { OrderOwnershipGuard } from './guards/order-ownership.guard';
import {
  OrderAccess,
  type AuthenticatedOrderRequest,
} from './decorators/order-access.decorator';

@Controller('api/orders')
@UseGuards(OrderAuthGuard, OrderOwnershipGuard)
export class OrderController {
  private readonly logger = new Logger(OrderController.name);

  constructor(private readonly orderService: OrderService) {}

  @Post()
  @OrderAccess({
    allowGuest: true,
    roles: ['CUSTOMER', 'SUPER_ADMIN', 'ADMIN', 'WAITER'],
    ownership: 'create',
  })
  async create(
    @Body() createOrderDto: CreateOrderDto,
    @Req() req: AuthenticatedOrderRequest,
  ) {
    try {
      const auth = req.orderAuth;
      if (auth?.type === 'customer') {
        createOrderDto.customer_id = auth.user.userId;
      } else if (auth?.type === 'guest') {
        delete createOrderDto.customer_id;
        createOrderDto.table_id = auth.tableSession.tableId;
      }

      const fallbackRestaurantId =
        auth?.type === 'staff'
          ? (auth.user.restaurantId ?? undefined)
          : undefined;

      this.logger.log('[Order Controller] Creating order', {
        orderId: createOrderDto.orderId,
        table_id: createOrderDto.table_id,
        itemCount: createOrderDto.items?.length,
      });
      const order = await this.orderService.create(
        createOrderDto,
        fallbackRestaurantId,
      );
      this.logger.log('[Order Controller] Order created successfully', {
        id: order.id,
        orderId: order.orderId,
      });
      return {
        success: true,
        data: order,
      };
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      this.logger.error('[Order Controller] Error creating order', error);
      const message = error instanceof Error ? error.message : 'Unknown error';
      const stack = error instanceof Error ? error.stack : undefined;

      throw new HttpException(
        {
          success: false,
          message: 'Failed to create order',
          error: message,
          details: stack,
          timestamp: new Date().toISOString(),
        },
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  @Get('by-orderId/:orderId')
  @OrderAccess({
    allowGuest: true,
    roles: ['CUSTOMER', 'SUPER_ADMIN', 'ADMIN', 'WAITER', 'KITCHEN'],
    ownership: 'order-by-orderId',
  })
  async findByOrderId(@Param('orderId') orderId: string) {
    try {
      const order = await this.orderService.findByOrderId(orderId);
      return {
        success: true,
        data: order,
      };
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      throw new HttpException(
        {
          success: false,
          message: 'Order not found',
          error: error instanceof Error ? error.message : 'Unknown error',
        },
        HttpStatus.NOT_FOUND,
      );
    }
  }

  @Put('by-orderId/:orderId')
  @OrderAccess({
    allowGuest: false,
    roles: ['SUPER_ADMIN', 'ADMIN', 'WAITER', 'KITCHEN'],
    ownership: 'order-by-orderId',
  })
  async updateByOrderId(
    @Param('orderId') orderId: string,
    @Body() updateOrderDto: UpdateOrderDto,
  ) {
    try {
      const order = await this.orderService.updateByOrderId(
        orderId,
        updateOrderDto,
      );
      return {
        success: true,
        data: order,
      };
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      throw new HttpException(
        {
          success: false,
          message: 'Failed to update order',
          error: error instanceof Error ? error.message : 'Unknown error',
        },
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  @Put('by-orderId/:orderId/mark-paid')
  @OrderAccess({
    allowGuest: true,
    roles: ['CUSTOMER', 'SUPER_ADMIN', 'ADMIN', 'WAITER'],
    ownership: 'order-by-orderId',
  })
  async markAsPaidByOrderId(
    @Param('orderId') orderId: string,
    @Body()
    paymentData: {
      paymentMethod?: string;
      discountPercentage?: number;
      discountAmount?: number;
      finalTotal?: number;
    },
  ) {
    try {
      const order = await this.orderService.markAsPaidByOrderId(
        orderId,
        paymentData,
      );
      return {
        success: true,
        data: order,
        message: 'Order marked as paid',
      };
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      throw new HttpException(
        {
          success: false,
          message: 'Failed to mark order as paid',
          error: error instanceof Error ? error.message : 'Unknown error',
        },
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  @Put('by-orderId/:orderId/request-bill')
  @OrderAccess({
    allowGuest: true,
    roles: ['CUSTOMER', 'SUPER_ADMIN', 'ADMIN', 'WAITER'],
    ownership: 'order-by-orderId',
  })
  async requestBillByOrderId(@Param('orderId') orderId: string) {
    try {
      const order = await this.orderService.requestBillByOrderId(orderId);
      return {
        success: true,
        data: order,
        message: 'Bill requested',
      };
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      throw new HttpException(
        {
          success: false,
          message: 'Failed to request bill',
          error: error instanceof Error ? error.message : 'Unknown error',
        },
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  @Get(':id')
  @OrderAccess({
    allowGuest: true,
    roles: ['CUSTOMER', 'SUPER_ADMIN', 'ADMIN', 'WAITER', 'KITCHEN'],
    ownership: 'order-by-id',
  })
  async findById(@Param('id') id: number) {
    try {
      const order = await this.orderService.findById(id);
      return {
        success: true,
        data: order,
      };
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      throw new HttpException(
        {
          success: false,
          message: 'Order not found',
          error: error instanceof Error ? error.message : 'Unknown error',
        },
        HttpStatus.NOT_FOUND,
      );
    }
  }

  @Get('table/:tableId')
  @OrderAccess({
    allowGuest: true,
    roles: ['CUSTOMER', 'SUPER_ADMIN', 'ADMIN', 'WAITER', 'KITCHEN'],
    ownership: 'table',
  })
  async findByTableId(
    @Param('tableId') tableId: string,
    @Req() req: AuthenticatedOrderRequest,
  ) {
    try {
      const orders = await this.orderService.findByTableId(tableId);
      const auth = req.orderAuth;
      const filteredOrders =
        auth?.type === 'customer'
          ? orders.filter(
              (order) =>
                order.customer_id === null ||
                order.customer_id === auth.user.userId,
            )
          : auth?.type === 'guest'
            ? orders.filter((order) => order.customer_id === null)
            : orders;

      return {
        success: true,
        data: filteredOrders,
      };
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      throw new HttpException(
        {
          success: false,
          message: 'Failed to fetch orders',
          error: error instanceof Error ? error.message : 'Unknown error',
        },
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  @Get('customer/:customerId')
  @OrderAccess({
    allowGuest: false,
    roles: ['CUSTOMER', 'SUPER_ADMIN', 'ADMIN', 'WAITER', 'KITCHEN'],
    ownership: 'customer',
  })
  async findByCustomerId(
    @Param('customerId') customerId: string,
    @Req() req: AuthenticatedOrderRequest,
  ) {
    try {
      const restaurantId = this.getStaffRestaurantScope(req);
      const orders = await this.orderService.findByCustomerId(
        customerId,
        restaurantId,
      );
      return {
        success: true,
        data: orders,
      };
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      throw new HttpException(
        {
          success: false,
          message: 'Failed to fetch orders',
          error: error instanceof Error ? error.message : 'Unknown error',
        },
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  @Get('history/:customerId')
  @OrderAccess({
    allowGuest: false,
    roles: ['CUSTOMER', 'SUPER_ADMIN', 'ADMIN', 'WAITER', 'KITCHEN'],
    ownership: 'customer',
  })
  async getOrderHistory(
    @Param('customerId') customerId: string,
    @Req() req: AuthenticatedOrderRequest,
  ) {
    try {
      const restaurantId = this.getStaffRestaurantScope(req);
      const orders = await this.orderService.getOrderHistory(
        customerId,
        restaurantId,
      );
      return {
        success: true,
        data: orders,
      };
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      throw new HttpException(
        {
          success: false,
          message: 'Failed to fetch order history',
          error: error instanceof Error ? error.message : 'Unknown error',
        },
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  @Put(':id')
  @OrderAccess({
    allowGuest: false,
    roles: ['SUPER_ADMIN', 'ADMIN', 'WAITER', 'KITCHEN'],
    ownership: 'order-by-id',
  })
  async update(
    @Param('id') id: number,
    @Body() updateOrderDto: UpdateOrderDto,
  ) {
    try {
      const order = await this.orderService.update(id, updateOrderDto);
      return {
        success: true,
        data: order,
      };
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      throw new HttpException(
        {
          success: false,
          message: 'Failed to update order',
          error: error instanceof Error ? error.message : 'Unknown error',
        },
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  @Put(':id/mark-paid')
  @OrderAccess({
    allowGuest: true,
    roles: ['CUSTOMER', 'SUPER_ADMIN', 'ADMIN', 'WAITER'],
    ownership: 'order-by-id',
  })
  async markAsPaid(@Param('id') id: number) {
    try {
      const order = await this.orderService.markAsPaid(id);
      return {
        success: true,
        data: order,
        message: 'Order marked as paid',
      };
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      throw new HttpException(
        {
          success: false,
          message: 'Failed to mark order as paid',
          error: error instanceof Error ? error.message : 'Unknown error',
        },
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  @Put(':id/request-bill')
  @OrderAccess({
    allowGuest: true,
    roles: ['CUSTOMER', 'SUPER_ADMIN', 'ADMIN', 'WAITER'],
    ownership: 'order-by-id',
  })
  async requestBill(@Param('id') id: number) {
    try {
      const order = await this.orderService.requestBill(id);
      return {
        success: true,
        data: order,
        message: 'Bill requested',
      };
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      throw new HttpException(
        {
          success: false,
          message: 'Failed to request bill',
          error: error instanceof Error ? error.message : 'Unknown error',
        },
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  @Delete('by-orderId/:orderId')
  @OrderAccess({
    allowGuest: false,
    roles: ['SUPER_ADMIN', 'ADMIN'],
    ownership: 'order-by-orderId',
  })
  async deleteByOrderId(@Param('orderId') orderId: string) {
    try {
      await this.orderService.deleteByOrderId(orderId);
      return {
        success: true,
        message: 'Order deleted successfully',
      };
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      throw new HttpException(
        {
          success: false,
          message: 'Failed to delete order',
          error: error instanceof Error ? error.message : 'Unknown error',
        },
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  @Delete(':id')
  @OrderAccess({
    allowGuest: false,
    roles: ['SUPER_ADMIN', 'ADMIN'],
    ownership: 'order-by-id',
  })
  async delete(@Param('id') id: number) {
    try {
      await this.orderService.delete(id);
      return {
        success: true,
        message: 'Order deleted successfully',
      };
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      throw new HttpException(
        {
          success: false,
          message: 'Failed to delete order',
          error: error instanceof Error ? error.message : 'Unknown error',
        },
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  @Get()
  @OrderAccess({
    allowGuest: false,
    roles: ['SUPER_ADMIN', 'ADMIN', 'WAITER', 'KITCHEN'],
    ownership: 'staff-restaurant',
  })
  async getAll(
    @Req() req: AuthenticatedOrderRequest,
    @Query('skip') skip: number = 0,
    @Query('take') take: number = 10,
  ) {
    try {
      const restaurantId = this.getStaffRestaurantScope(req);
      const orders = await this.orderService.getAllOrders(
        skip,
        take,
        restaurantId,
      );
      return {
        success: true,
        data: orders,
      };
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      throw new HttpException(
        {
          success: false,
          message: 'Failed to fetch orders',
          error: error instanceof Error ? error.message : 'Unknown error',
        },
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  @Get('revenue/total')
  @OrderAccess({
    allowGuest: false,
    roles: ['SUPER_ADMIN', 'ADMIN'],
    ownership: 'staff-restaurant',
  })
  async getTotalRevenue(@Req() req: AuthenticatedOrderRequest) {
    try {
      const restaurantId = this.getStaffRestaurantScope(req);
      const revenue = await this.orderService.getTotalRevenue(restaurantId);
      return {
        success: true,
        data: { revenue },
      };
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      throw new HttpException(
        {
          success: false,
          message: 'Failed to calculate revenue',
          error: error instanceof Error ? error.message : 'Unknown error',
        },
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  private getStaffRestaurantScope(
    req: AuthenticatedOrderRequest,
  ): string | undefined {
    const auth = req.orderAuth;
    if (auth?.type !== 'staff') {
      return undefined;
    }
    if (auth.user.role?.toUpperCase() === 'SUPER_ADMIN') {
      return undefined;
    }
    return auth.user.restaurantId ?? undefined;
  }
}
