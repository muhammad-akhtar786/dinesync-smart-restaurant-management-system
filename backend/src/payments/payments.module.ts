import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Order } from '../order/entities/order.entity';
import { OrderModule } from '../order/order.module';
import { Customer } from '../customer-auth/entities/customer.schema';
import { Users } from '../users/entities/user.schema';
import { TableModule } from '../table/table.module';
import { CustomerAuthModule } from '../customer-auth/customer-auth.module';
import { AdminAuthModule } from '../admin-auth/admin-auth.module';
import { Payment } from './entities/payment.entity';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { SafepayService } from './safepay.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Payment, Order, Users, Customer]),
    OrderModule,
    TableModule,
    CustomerAuthModule,
    AdminAuthModule,
  ],
  controllers: [PaymentsController],
  providers: [PaymentsService, SafepayService],
  exports: [PaymentsService, SafepayService],
})
export class PaymentsModule {}
