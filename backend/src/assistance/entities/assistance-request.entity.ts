import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum AssistanceRequestType {
  CALL_WAITER = 'CALL_WAITER',
  REQUEST_BILL = 'REQUEST_BILL',
  OTHER = 'OTHER',
}

export enum AssistanceRequestStatus {
  PENDING = 'PENDING',
  ACKNOWLEDGED = 'ACKNOWLEDGED',
  RESOLVED = 'RESOLVED',
}

@Entity('assistance_requests')
@Index(['restaurantId', 'status'])
export class AssistanceRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'restaurant_id' })
  restaurantId: string;

  @Column({ name: 'table_id' })
  tableId: string;

  @Column({ name: 'table_number', nullable: true })
  tableNumber: string;

  @Column({ name: 'customer_id', nullable: true })
  customerId: string;

  @Column({ name: 'guest_name', nullable: true })
  guestName: string;

  @Column({
    type: 'enum',
    enum: AssistanceRequestType,
    default: AssistanceRequestType.CALL_WAITER,
  })
  type: AssistanceRequestType;

  @Column({ type: 'text', nullable: true })
  message: string;

  @Column({
    type: 'enum',
    enum: AssistanceRequestStatus,
    default: AssistanceRequestStatus.PENDING,
  })
  status: AssistanceRequestStatus;

  @Column({ name: 'acknowledged_by', nullable: true })
  acknowledgedBy: string;

  @Column({ name: 'acknowledged_at', type: 'timestamp', nullable: true })
  acknowledgedAt: Date;

  @Column({ name: 'resolved_by', nullable: true })
  resolvedBy: string;

  @Column({ name: 'resolved_at', type: 'timestamp', nullable: true })
  resolvedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
