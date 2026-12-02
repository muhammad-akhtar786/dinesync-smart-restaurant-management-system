import {
  Controller,
  Get,
  Put,
  Param,
  UseGuards,
  HttpCode,
  HttpStatus,
  HttpException,
} from '@nestjs/common';
import { OrderService } from '../order/order.service';
import { AdminGuard } from '../admin-auth/guards/admin.guard';
import { CurrentUser } from '../customer-auth/decorators/current-user.decorator';
import type { AuthUser } from '../customer-auth/interfaces/auth-user.interface';

@Controller('api/kitchen')
@UseGuards(AdminGuard)
export class KitchenController {
  constructor(private readonly orderService: OrderService) {}

  /**
   * Get all orders for kitchen (RECEIVED, PREPARING, READY statuses)
   */
  @Get('orders')
  async getKitchenOrders(@CurrentUser() user: AuthUser) {
    try {
      const orders = await this.orderService.getKitchenOrders(
        user.restaurantId,
      );
      return {
        success: true,
        data: orders,
      };
    } catch (error) {
      throw new HttpException(
        {
          success: false,
          message: 'Failed to fetch kitchen orders',
          error: error instanceof Error ? error.message : 'Unknown error',
        },
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  private async handleKitchenStatusUpdate(
    orderId: string,
    status: 'received' | 'preparing' | 'ready',
    user: AuthUser,
  ) {
    try {
      const order = await this.orderService.updateKitchenStatus(
        orderId,
        status,
        user.restaurantId,
      );
      return {
        success: true,
        data: order,
      };
    } catch (error) {
      const statusCode =
        error instanceof HttpException
          ? error.getStatus()
          : HttpStatus.BAD_REQUEST;
      throw new HttpException(
        {
          success: false,
          message: 'Failed to update order status',
          error: error instanceof Error ? error.message : 'Unknown error',
        },
        statusCode,
      );
    }
  }

  /**
   * Move order to RECEIVED status
   */
  @Put('orders/:orderId/received')
  @HttpCode(HttpStatus.OK)
  async moveToReceived(
    @Param('orderId') orderId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.handleKitchenStatusUpdate(orderId, 'received', user);
  }

  /**
   * Move order to PREPARING status
   */
  @Put('orders/:orderId/preparing')
  @HttpCode(HttpStatus.OK)
  async moveToPreparing(
    @Param('orderId') orderId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.handleKitchenStatusUpdate(orderId, 'preparing', user);
  }

  /**
   * Move order to READY status
   */
  @Put('orders/:orderId/ready')
  @HttpCode(HttpStatus.OK)
  async moveToReady(
    @Param('orderId') orderId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.handleKitchenStatusUpdate(orderId, 'ready', user);
  }
}
