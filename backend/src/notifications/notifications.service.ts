import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  CustomerNotification,
  CustomerNotificationType,
} from './entities/customer-notification.entity';

export interface CreateCustomerNotificationInput {
  customerId?: string | null;
  tableId?: string | null;
  restaurantId: string;
  orderId?: string | null;
  assistanceRequestId?: string | null;
  type: CustomerNotificationType;
  title: string;
  message: string;
}

@Injectable()
export class NotificationsService {
  constructor(
    @InjectRepository(CustomerNotification)
    private readonly notificationRepository: Repository<CustomerNotification>,
  ) {}

  async createNotification(
    input: CreateCustomerNotificationInput,
  ): Promise<CustomerNotification> {
    const notification = this.notificationRepository.create({
      customerId: input.customerId ?? null,
      tableId: input.tableId ?? null,
      restaurantId: input.restaurantId,
      orderId: input.orderId ?? null,
      assistanceRequestId: input.assistanceRequestId ?? null,
      type: input.type,
      title: input.title,
      message: input.message,
      isRead: false,
    });

    return this.notificationRepository.save(notification);
  }

  async getNotifications(
    customerId?: string,
    tableId?: string,
  ): Promise<{ notifications: CustomerNotification[]; unreadCount: number }> {
    if (!customerId && !tableId) {
      throw new UnauthorizedException('Customer or table session is required');
    }

    const qb = this.notificationRepository
      .createQueryBuilder('notification')
      .orderBy('notification.createdAt', 'DESC')
      .take(50);

    if (customerId && tableId) {
      qb.where(
        '(notification.customerId = :customerId OR (notification.customerId IS NULL AND notification.tableId = :tableId))',
        { customerId, tableId },
      );
    } else if (customerId) {
      qb.where('notification.customerId = :customerId', { customerId });
    } else {
      qb.where(
        'notification.customerId IS NULL AND notification.tableId = :tableId',
        { tableId },
      );
    }

    const notifications = await qb.getMany();
    const unreadCount = notifications.filter((n) => !n.isRead).length;

    return { notifications, unreadCount };
  }

  async markAsRead(
    id: string,
    customerId?: string,
    tableId?: string,
  ): Promise<CustomerNotification> {
    if (!customerId && !tableId) {
      throw new UnauthorizedException('Customer or table session is required');
    }

    const notification = await this.notificationRepository.findOne({
      where: { id },
    });

    if (!notification) {
      throw new NotFoundException('Notification not found');
    }

    const ownsByCustomer =
      Boolean(customerId) && notification.customerId === customerId;
    const ownsByTable =
      !notification.customerId &&
      Boolean(tableId) &&
      notification.tableId === tableId;

    if (!ownsByCustomer && !ownsByTable) {
      throw new NotFoundException('Notification not found');
    }

    notification.isRead = true;
    return this.notificationRepository.save(notification);
  }

  async markAllAsRead(customerId?: string, tableId?: string): Promise<void> {
    const { notifications } = await this.getNotifications(customerId, tableId);
    const unreadIds = notifications.filter((n) => !n.isRead).map((n) => n.id);
    if (unreadIds.length === 0) {
      return;
    }

    await this.notificationRepository
      .createQueryBuilder()
      .update(CustomerNotification)
      .set({ isRead: true })
      .whereInIds(unreadIds)
      .execute();
  }
}
