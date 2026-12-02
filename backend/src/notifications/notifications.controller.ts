import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { OrderAuthGuard } from '../order/guards/order-auth.guard';
import {
  OrderAccess,
  type AuthenticatedOrderRequest,
} from '../order/decorators/order-access.decorator';

@Controller('api/notifications')
@UseGuards(OrderAuthGuard)
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  private extractIdentity(req: AuthenticatedOrderRequest): {
    customerId?: string;
    tableId?: string;
  } {
    const customerId =
      req.orderAuth?.type === 'customer' ? req.orderAuth.user.userId : undefined;
    const tableId = req.tableSession?.tableId;
    return { customerId, tableId };
  }

  @Get()
  @OrderAccess({
    allowGuest: true,
    roles: ['CUSTOMER'],
    ownership: 'none',
  })
  async getMyNotifications(@Req() req: AuthenticatedOrderRequest) {
    const { customerId, tableId } = this.extractIdentity(req);
    const result = await this.notificationsService.getNotifications(
      customerId,
      tableId,
    );
    return {
      success: true,
      data: result.notifications,
      unreadCount: result.unreadCount,
    };
  }

  @Put('read-all')
  @OrderAccess({
    allowGuest: true,
    roles: ['CUSTOMER'],
    ownership: 'none',
  })
  @HttpCode(HttpStatus.OK)
  async markAllAsRead(@Req() req: AuthenticatedOrderRequest) {
    const { customerId, tableId } = this.extractIdentity(req);
    await this.notificationsService.markAllAsRead(customerId, tableId);
    return {
      success: true,
      message: 'All notifications marked as read',
    };
  }

  @Put(':id/read')
  @OrderAccess({
    allowGuest: true,
    roles: ['CUSTOMER'],
    ownership: 'none',
  })
  @HttpCode(HttpStatus.OK)
  async markAsRead(
    @Param('id') id: string,
    @Req() req: AuthenticatedOrderRequest,
  ) {
    const { customerId, tableId } = this.extractIdentity(req);
    const data = await this.notificationsService.markAsRead(
      id,
      customerId,
      tableId,
    );
    return {
      success: true,
      data,
    };
  }
}
