import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UsersService } from './users.service';
import { UsersController } from './users.controller';
import { Users } from './entities/user.schema';
import { UserCredentials } from './entities/user-credentials.schema';
import { Role } from './entities/role.schema';
import { Table } from '../table/entities/table.entity';
import { Customer } from '../customer-auth/entities/customer.schema';
import { Order } from '../order/entities/order.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Users,
      UserCredentials,
      Role,
      Table,
      Customer,
      Order,
    ]),
  ],
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}

