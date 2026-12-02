import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AssistanceRequest } from './entities/assistance-request.entity';
import { AssistanceService } from './assistance.service';
import { AssistanceController } from './assistance.controller';
import { Table } from '../table/entities/table.entity';
import { TableModule } from '../table/table.module';
import { AdminAuthModule } from '../admin-auth/admin-auth.module';
import { CustomerAuthModule } from '../customer-auth/customer-auth.module';
import { OrderModule } from '../order/order.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([AssistanceRequest, Table]),
    TableModule,
    AdminAuthModule,
    CustomerAuthModule,
    OrderModule,
    NotificationsModule,
  ],
  controllers: [AssistanceController],
  providers: [AssistanceService],
  exports: [AssistanceService],
})
export class AssistanceModule {}
