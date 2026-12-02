import { NotFoundException, UnauthorizedException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { NotificationsService } from './notifications.service';
import {
  CustomerNotification,
  CustomerNotificationType,
} from './entities/customer-notification.entity';

describe('NotificationsService', () => {
  let service: NotificationsService;
  let repo: jest.Mocked<Repository<CustomerNotification>>;
  let qb: any;

  beforeEach(() => {
    qb = {
      orderBy: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([]),
      update: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
      whereInIds: jest.fn().mockReturnThis(),
      execute: jest.fn().mockResolvedValue({ affected: 1 }),
    };

    repo = {
      create: jest.fn((data) => ({ id: 'notif-1', ...data }) as CustomerNotification),
      save: jest.fn((entity) => Promise.resolve(entity as CustomerNotification)),
      findOne: jest.fn(),
      createQueryBuilder: jest.fn().mockReturnValue(qb),
    } as unknown as jest.Mocked<Repository<CustomerNotification>>;

    service = new NotificationsService(repo);
  });

  it('creates and persists a customer notification', async () => {
    const created = await service.createNotification({
      customerId: 'cust-1',
      tableId: 'table-1',
      restaurantId: 'rest-1',
      orderId: 'ORD-1',
      type: CustomerNotificationType.ORDER_READY,
      title: 'Order Ready',
      message: 'Your order is ready!',
    });

    expect(created.isRead).toBe(false);
    expect(created.type).toBe(CustomerNotificationType.ORDER_READY);
    expect(repo.save).toHaveBeenCalled();
  });

  it('returns notifications and unreadCount for customer or guest table', async () => {
    qb.getMany.mockResolvedValue([
      { id: 'n1', isRead: false },
      { id: 'n2', isRead: true },
    ]);

    const res = await service.getNotifications('cust-1', 'table-1');
    expect(res.unreadCount).toBe(1);
    expect(res.notifications).toHaveLength(2);
  });

  it('throws UnauthorizedException when neither customerId nor tableId is provided', async () => {
    await expect(service.getNotifications()).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('marks owned notification as read and blocks cross-customer access', async () => {
    repo.findOne.mockResolvedValueOnce({
      id: 'n1',
      customerId: 'cust-1',
      isRead: false,
    } as CustomerNotification);

    const updated = await service.markAsRead('n1', 'cust-1');
    expect(updated.isRead).toBe(true);

    repo.findOne.mockResolvedValueOnce({
      id: 'n2',
      customerId: 'cust-2',
      isRead: false,
    } as CustomerNotification);

    await expect(service.markAsRead('n2', 'cust-1')).rejects.toThrow(
      NotFoundException,
    );
  });
});
