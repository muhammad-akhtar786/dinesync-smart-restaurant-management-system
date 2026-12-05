import { forwardRef, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CustomerNotification } from './entities/customer-notification.entity';
import { NotificationsService } from './notifications.service';
import { NotificationsController } from './notifications.controller';
import { OrderModule } from '../order/order.module';
import { TableModule } from '../table/table.module';
import { AdminAuthModule } from '../admin-auth/admin-auth.module';
import { CustomerAuthModule } from '../customer-auth/customer-auth.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([CustomerNotification]),
    TableModule,
    AdminAuthModule,
    CustomerAuthModule,
    forwardRef(() => OrderModule),
  ],
  controllers: [NotificationsController],
  providers: [NotificationsService],
  exports: [NotificationsService],
})
export class NotificationsModule {}
