import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export enum CustomerNotificationType {
  ORDER_ACCEPTED = 'ORDER_ACCEPTED',
  ORDER_REJECTED = 'ORDER_REJECTED',
  ORDER_PREPARING = 'ORDER_PREPARING',
  ORDER_READY = 'ORDER_READY',
  ORDER_SERVED = 'ORDER_SERVED',
  ORDER_PAID = 'ORDER_PAID',
  ASSISTANCE_ACKNOWLEDGED = 'ASSISTANCE_ACKNOWLEDGED',
  ASSISTANCE_RESOLVED = 'ASSISTANCE_RESOLVED',
  SYSTEM = 'SYSTEM',
}

@Entity('customer_notifications')
@Index(['customerId', 'isRead'])
@Index(['tableId', 'isRead'])
export class CustomerNotification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'customer_id', nullable: true })
  customerId: string;

  @Column({ name: 'table_id', nullable: true })
  tableId: string;

  @Column({ name: 'restaurant_id' })
  restaurantId: string;

  @Column({ name: 'order_id', nullable: true })
  orderId: string;

  @Column({ name: 'assistance_request_id', nullable: true })
  assistanceRequestId: string;

  @Column({
    type: 'enum',
    enum: CustomerNotificationType,
    default: CustomerNotificationType.SYSTEM,
  })
  type: CustomerNotificationType;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text' })
  message: string;

  @Column({ name: 'is_read', default: false })
  isRead: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
