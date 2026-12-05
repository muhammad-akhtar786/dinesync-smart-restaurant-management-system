import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  VersionColumn,
} from 'typeorm';
import { Table } from '../../table/entities/table.entity';
import { Customer } from '../../customer-auth/entities/customer.schema';
import { Users } from '../../users/entities/user.schema';

export enum OrderStatus {
  PENDING_ACCEPTANCE = 'pending_acceptance',
  ACCEPTED = 'accepted',
  REJECTED = 'rejected',
  RECEIVED = 'received',
  PREPARING = 'preparing',
  READY = 'ready',
  SERVED = 'served',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
}

export const VALID_ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  [OrderStatus.PENDING_ACCEPTANCE]: [
    OrderStatus.ACCEPTED,
    OrderStatus.REJECTED,
    OrderStatus.RECEIVED,
    OrderStatus.CANCELLED,
  ],
  [OrderStatus.ACCEPTED]: [
    OrderStatus.RECEIVED,
    OrderStatus.PREPARING,
    OrderStatus.CANCELLED,
  ],
  [OrderStatus.RECEIVED]: [
    OrderStatus.PREPARING,
    OrderStatus.CANCELLED,
  ],
  [OrderStatus.PREPARING]: [
    OrderStatus.READY,
    OrderStatus.CANCELLED,
  ],
  [OrderStatus.READY]: [
    OrderStatus.SERVED,
    OrderStatus.COMPLETED,
  ],
  [OrderStatus.SERVED]: [
    OrderStatus.COMPLETED,
  ],
  [OrderStatus.COMPLETED]: [],
  [OrderStatus.REJECTED]: [],
  [OrderStatus.CANCELLED]: [],
};

export interface OrderItemModifier {
  id?: string;
  name?: string;
  optionId?: string;
  optionName?: string;
  price?: number;
}

export interface OrderItem {
  id: string;
  menuItemId: string; // UUID, not number
  menuItemName: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  prepTimeMinutes?: number; // Added for kitchen tracking
  modifiers?: OrderItemModifier[];
  specialInstructions?: string;
}

const decimalTransformer = {
  to: (value: number | null | undefined) => value,
  from: (value: string | number | null | undefined): number | null => {
    if (value === null || value === undefined) return null;
    const parsed = parseFloat(String(value));
    return Number.isNaN(parsed) ? null : parsed;
  },
};

@Entity('orders')
export class Order {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 50, unique: true })
  orderId: string; // Custom order ID for frontend (order-{timestamp})

  @Column({ type: 'uuid', nullable: true })
  restaurantId: string | null; // Store restaurant for socket filtering

  @Column({ type: 'int', default: 0 })
  maxPrepTimeMinutes: number; // Max prep time among all items in this order

  @Column({ type: 'uuid', nullable: true })
  @ManyToOne(() => Table, { eager: false, nullable: true })
  @JoinColumn({ name: 'table_id' })
  table_id: string | null;

  @Column({ type: 'uuid', nullable: true })
  @ManyToOne(() => Customer, { eager: false, nullable: true })
  @JoinColumn({ name: 'customer_id' })
  customer_id: string | null;

  @Column({ type: 'varchar', length: 100 })
  tableNumber: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  guestName: string;

  @Column({ type: 'json' })
  items: OrderItem[];

  @Column({ type: 'text', nullable: true })
  specialRequests: string;

  @Column({ type: 'decimal', precision: 10, scale: 2, transformer: decimalTransformer })
  subtotal: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, transformer: decimalTransformer })
  tax: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, transformer: decimalTransformer })
  total: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0, transformer: decimalTransformer })
  discountPercentage: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0, transformer: decimalTransformer })
  discountAmount: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true, transformer: decimalTransformer })
  finalTotal: number;

  @Column({ type: 'varchar', length: 50, nullable: true })
  paymentMethod: string;

  @Column({ type: 'varchar', length: 64, nullable: true })
  invoiceNumber: string | null;

  @Column({
    type: 'enum',
    enum: OrderStatus,
    default: OrderStatus.PENDING_ACCEPTANCE,
  })
  status: OrderStatus;

  @Column({ type: 'boolean', default: false })
  isPaid: boolean;

  @Column({ type: 'timestamp', nullable: true })
  billRequestedAt: string | null;

  @Column({ type: 'timestamp', nullable: true })
  paidAt: string | null;

  // Waiter assignment and tracking
  @Column({ type: 'uuid', nullable: true })
  waiter_id: string | null;

  @ManyToOne(() => Users, { eager: false, nullable: true })
  @JoinColumn({ name: 'waiter_id' })
  waiter: Users;

  @Column({ type: 'timestamp', nullable: true })
  acceptedAt: Date | null;

  @Column({ type: 'timestamp', nullable: true })
  sentToKitchenAt: Date | null;

  @Column({ type: 'timestamp', nullable: true })
  rejectedAt: Date | null;

  @Column({ type: 'text', nullable: true })
  rejectionReason: string | null;

  @Column({ type: 'timestamp', nullable: true })
  servedAt: Date | null;

  @Column({ type: 'timestamp', nullable: true })
  lastItemAddedAt: Date | null;

  // Kitchen tracking timestamps
  @Column({ type: 'timestamp', nullable: true })
  kitchenReceivedAt: Date | null;

  @Column({ type: 'timestamp', nullable: true })
  kitchenPreparingAt: Date | null;

  @Column({ type: 'timestamp', nullable: true })
  kitchenReadyAt: Date | null;

  // Optimistic locking
  @VersionColumn()
  version: number;

  @CreateDateColumn({ type: 'timestamp' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamp' })
  updatedAt: Date;

  @Column({ type: 'boolean', default: false })
  isDeleted: boolean;
}
