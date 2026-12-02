import { forwardRef, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Order } from '../order/entities/order.entity';
import { PaymentTransaction } from './entities/payment-transaction.entity';
import { Table } from '../table/entities/table.entity';
import { MenuItem } from '../menu/entities/menu-item.entity';
import { AdminAuditLog } from '../admin-auth/entities/admin-audit-log.schema';
import { TableModule } from '../table/table.module';
import { AdminAuthModule } from '../admin-auth/admin-auth.module';
import { CustomerAuthModule } from '../customer-auth/customer-auth.module';
import { OrderService } from './order.service';
import { VNPayService } from './vnpay.service';
import { OrderController } from './order.controller';
import { VNPayController } from './vnpay.controller';
import { OrderGateway } from './order.gateway';
import { OrderAuthGuard } from './guards/order-auth.guard';
import { OrderOwnershipGuard } from './guards/order-ownership.guard';
import { Users } from '../users/entities/user.schema';
import { Customer } from '../customer-auth/entities/customer.schema';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Order,
      PaymentTransaction,
      Table,
      MenuItem,
      AdminAuditLog,
      Users,
      Customer,
    ]),
    TableModule,
    AdminAuthModule,
    CustomerAuthModule,
    forwardRef(() => NotificationsModule),
  ],
  providers: [
    OrderService,
    VNPayService,
    OrderGateway,
    OrderAuthGuard,
    OrderOwnershipGuard,
  ],
  controllers: [OrderController, VNPayController],
  exports: [OrderService, VNPayService, OrderGateway, OrderAuthGuard],
})
export class OrderModule {}
