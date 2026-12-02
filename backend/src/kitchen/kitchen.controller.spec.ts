import { ForbiddenException, HttpException, HttpStatus } from '@nestjs/common';
import { KitchenController } from './kitchen.controller';
import { OrderService } from '../order/order.service';
import type { AuthUser } from '../customer-auth/interfaces/auth-user.interface';

describe('KitchenController', () => {
  let controller: KitchenController;
  let orderService: jest.Mocked<
    Pick<OrderService, 'getKitchenOrders' | 'updateKitchenStatus'>
  >;

  const kitchenUser = {
    userId: 'kitchen-1',
    restaurantId: 'rest-1',
    role: 'KITCHEN',
  } as unknown as AuthUser;

  beforeEach(() => {
    orderService = {
      getKitchenOrders: jest.fn(),
      updateKitchenStatus: jest.fn(),
    };
    controller = new KitchenController(orderService as unknown as OrderService);
  });

  it('passes authenticated restaurantId when updating kitchen order status', async () => {
    const updatedOrder = { orderId: 'ORD-1', status: 'preparing' };
    orderService.updateKitchenStatus.mockResolvedValue(updatedOrder as any);

    const res = await controller.moveToPreparing('ORD-1', kitchenUser);

    expect(orderService.updateKitchenStatus).toHaveBeenCalledWith(
      'ORD-1',
      'preparing',
      'rest-1',
    );
    expect(res).toEqual({ success: true, data: updatedOrder });
  });

  it('preserves ForbiddenException status when cross-restaurant update fails', async () => {
    orderService.updateKitchenStatus.mockRejectedValue(
      new ForbiddenException('You do not have access to update orders for another restaurant'),
    );

    try {
      await controller.moveToReady('ORD-OTHER', kitchenUser);
      fail('Expected HttpException');
    } catch (error) {
      expect(error).toBeInstanceOf(HttpException);
      expect((error as HttpException).getStatus()).toBe(HttpStatus.FORBIDDEN);
    }
  });
});
