import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ManagerController } from './manager.controller';
import { OrderModule } from '../order/order.module';
import { Order } from '../order/entities/order.entity';
import { Table } from '../table/entities/table.entity';
import { Users } from '../users/entities/user.schema';
import { AssistanceRequest } from '../assistance/entities/assistance-request.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([Order, Table, Users, AssistanceRequest]),
    OrderModule,
  ],
  controllers: [ManagerController],
})
export class ManagerModule {}
