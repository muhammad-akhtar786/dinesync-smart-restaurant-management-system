import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { Repository } from 'typeorm';
import { OrderService } from './order.service';
import { Order, OrderStatus } from './entities/order.entity';
import { Table } from '../table/entities/table.entity';
import { MenuItem } from '../menu/entities/menu-item.entity';
import { OrderGateway } from './order.gateway';

describe('OrderService (Waiter Billing & Reconciliation)', () => {
  let service: OrderService;
  let orderRepo: any;
  let orderGateway: any;
  let notificationsService: any;

  beforeEach(() => {
    orderRepo = {
      findOne: jest.fn(),
      save: jest.fn((order) => Promise.resolve(order)),
    };
    orderGateway = {
      broadcastOrderUpdate: jest.fn(),
    };
    notificationsService = {
      createNotification: jest.fn().mockResolvedValue({}),
    };

    service = new OrderService(
      orderRepo as Repository<Order>,
      {} as Repository<Table>,
      {} as Repository<MenuItem>,
      orderGateway as OrderGateway,
      notificationsService,
    );
  });

  it('computes invoice summary with auto 10% discount when total > 100', async () => {
    orderRepo.findOne.mockResolvedValue({
      id: 1,
      orderId: 'ORD-100',
      restaurantId: 'rest-1',
      tableNumber: 'T3',
      subtotal: 110,
      tax: 10,
      total: 120,
      isPaid: false,
      items: [],
    });

    const invoice = await service.getOrderInvoice('ORD-100', 'rest-1');
    expect(invoice.discountPercentage).toBe(10);
    expect(invoice.discountAmount).toBe(12);
    expect(invoice.finalTotal).toBe(108);
    expect(invoice.paymentStatus).toBe('UNPAID');
  });

  it('marks order as paid, sets COMPLETED, invoiceNumber, and notifies customer', async () => {
    orderRepo.findOne.mockResolvedValue({
      id: 5,
      orderId: 'ORD-5',
      restaurantId: 'rest-1',
      customer_id: 'cust-1',
      table_id: 'table-1',
      total: 50,
      isPaid: false,
      status: OrderStatus.SERVED,
    });

    const paid = await service.markAsPaidByOrderId(
      'ORD-5',
      { paymentMethod: 'cash', amountTendered: 60 },
      'rest-1',
    );

    expect(paid.isPaid).toBe(true);
    expect(paid.status).toBe(OrderStatus.COMPLETED);
    expect(paid.invoiceNumber).toMatch(/^INV-/);
    expect(orderGateway.broadcastOrderUpdate).toHaveBeenCalledWith('ORD-5', paid);
    expect(notificationsService.createNotification).toHaveBeenCalled();
  });

  it('rejects already paid, underpaid, or cross-restaurant billing', async () => {
    orderRepo.findOne.mockResolvedValueOnce({
      id: 1,
      orderId: 'ORD-1',
      restaurantId: 'rest-2',
      isPaid: false,
    });
    await expect(
      service.markAsPaidByOrderId('ORD-1', { paymentMethod: 'cash' }, 'rest-1'),
    ).rejects.toThrow(ForbiddenException);

    orderRepo.findOne.mockResolvedValueOnce({
      id: 2,
      orderId: 'ORD-2',
      restaurantId: 'rest-1',
      isPaid: true,
    });
    await expect(
      service.markAsPaidByOrderId('ORD-2', { paymentMethod: 'cash' }, 'rest-1'),
    ).rejects.toThrow(ConflictException);

    orderRepo.findOne.mockResolvedValueOnce({
      id: 3,
      orderId: 'ORD-3',
      restaurantId: 'rest-1',
      total: 80,
      isPaid: false,
    });
    await expect(
      service.markAsPaidByOrderId(
        'ORD-3',
        { paymentMethod: 'cash', amountTendered: 50 },
        'rest-1',
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('reconciles multiple table orders under a shared invoice number and computes changeDue', async () => {
    orderRepo.findOne
      .mockResolvedValueOnce({
        id: 10,
        orderId: 'ORD-10',
        restaurantId: 'rest-1',
        total: 60,
        isPaid: false,
      })
      .mockResolvedValueOnce({
        id: 11,
        orderId: 'ORD-11',
        restaurantId: 'rest-1',
        total: 60,
        isPaid: false,
      });

    const result = await service.reconcileTableBilling(
      ['ORD-10', 'ORD-11'],
      { paymentMethod: 'cash', amountTendered: 120 },
      'rest-1',
    );

    expect(result.baseTotal).toBe(120);
    expect(result.discountPercentage).toBe(10);
    expect(result.discountAmount).toBe(12);
    expect(result.finalTotal).toBe(108);
    expect(result.changeDue).toBe(12);
    expect(result.orders).toHaveLength(2);
    expect(result.orders[0].invoiceNumber).toBe(result.invoiceNumber);
    expect(result.orders[1].invoiceNumber).toBe(result.invoiceNumber);
  });
});
