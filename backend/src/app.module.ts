import { Module } from '@nestjs/common';
import { CacheModule } from '@nestjs/cache-manager';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { TableModule } from './table/table.module';
import { MenuModule } from './menu/menu.module';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { CustomerAuthModule } from './customer-auth/customer-auth.module';
import { UsersModule } from './users/users.module';
import { ProfileModule } from './profile/profile.module';
import { ReviewModule } from './review/review.module';
import { OrderModule } from './order/order.module';
import { AdminAuthModule } from './admin-auth/admin-auth.module';

import { WaiterModule } from './waiter/waiter.module';
import { ManagerModule } from './manager/manager.module';
import { KitchenModule } from './kitchen/kitchen.module';
import { SuperAdminModule } from './super-admin/super-admin.module';
import { ReportsModule } from './reports/reports.module';
import { SeedModule } from './seed/seed.module';
import { AssistanceModule } from './assistance/assistance.module';
import { NotificationsModule } from './notifications/notifications.module';
import { GamesModule } from './games/games.module';
import { PaymentsModule } from './payments/payments.module';
import { databaseEntities } from './database/entities';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['backend/.env', '.env'],
    }),
    CacheModule.register({
      isGlobal: true,
      ttl: 60000, // 1 minute default TTL
      max: 100, // maximum number of items in cache
    }),
    ScheduleModule.forRoot(),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        host: config.get<string>('DB_HOST'),
        port: Number(config.getOrThrow<string>('DB_PORT')),
        username: config.get<string>('DB_USERNAME'),
        password: config.get<string>('DB_PASSWORD'),
        database: config.get<string>('DB_NAME'),
        entities: databaseEntities,
        migrations: [__dirname + '/migrations/*{.ts,.js}'],
        synchronize: config.get<string>('NODE_ENV') !== 'production',
        migrationsRun: config.get<string>('DB_RUN_MIGRATIONS') === 'true',
        extra: {
          max: 20,
          idleTimeoutMillis: 30000,
          keepAlive: true,
          keepAliveInitialDelayMillis: 10000,
        },
        retryAttempts: 3,
        retryDelay: 3000,
      }),
    }),
    TableModule,
    MenuModule,
    CustomerAuthModule,
    AdminAuthModule,
    UsersModule,
    ProfileModule,
    ReviewModule,
    OrderModule,
    WaiterModule,
    ManagerModule,
    KitchenModule,
    SuperAdminModule,
    ReportsModule,
    SeedModule,
    AssistanceModule,
    NotificationsModule,
    GamesModule,
    PaymentsModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
