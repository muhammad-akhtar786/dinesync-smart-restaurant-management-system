import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AdminGuard } from '../admin-auth/guards/admin.guard';
import { AdminJwtStrategy } from '../admin-auth/strategies/jwt.strategy';
import { Customer } from '../customer-auth/entities/customer.schema';
import { CustomerJwtAuthGuard } from '../customer-auth/guards/customer-jwt-auth.guard';
import { CustomerJwtStrategy } from '../customer-auth/strategies/customer-jwt.strategy';
import { TableService } from '../table/table.service';
import { Users, UserStatus } from '../users/entities/user.schema';
import { Order, OrderStatus } from './entities/order.entity';
import { OrderAuthGuard } from './guards/order-auth.guard';
import { OrderOwnershipGuard } from './guards/order-ownership.guard';
import { OrderController } from './order.controller';
import { OrderService } from './order.service';

describe('OrderController (Authentication & Ownership)', () => {
  let app: INestApplication<App>;
  let jwtService: JwtService;
  let mockUserRepo: { findOne: jest.Mock };
  let mockCustomerRepo: { findOne: jest.Mock };
  let mockTableService: {
    verifyQrToken: jest.Mock;
    findOne: jest.Mock;
  };
  let mockOrderService: {
    create: jest.Mock;
    findByOrderId: jest.Mock;
    findById: jest.Mock;
    findByTableId: jest.Mock;
    findByCustomerId: jest.Mock;
    getOrderHistory: jest.Mock;
    update: jest.Mock;
    updateByOrderId: jest.Mock;
    markAsPaid: jest.Mock;
    markAsPaidByOrderId: jest.Mock;
    requestBill: jest.Mock;
    requestBillByOrderId: jest.Mock;
    delete: jest.Mock;
    deleteByOrderId: jest.Mock;
    getAllOrders: jest.Mock;
    getTotalRevenue: jest.Mock;
  };

  const jwtSecret = 'test-order-security-secret';

  const makeOrder = (overrides: Partial<Order> = {}): Order =>
    ({
      id: 1,
      orderId: 'order-1001',
      restaurantId: 'rest-1',
      table_id: 'table-1',
      customer_id: 'cust-1',
      tableNumber: 'T1',
      guestName: 'Alice',
      items: [
        {
          id: 'item-1',
          menuItemId: 'menu-1',
          menuItemName: 'Pho',
          quantity: 1,
          unitPrice: 12,
          totalPrice: 12,
        },
      ],
      specialRequests: '',
      subtotal: 12,
      tax: 1.2,
      total: 13.2,
      status: OrderStatus.PENDING_ACCEPTANCE,
      isPaid: false,
      isDeleted: false,
      ...overrides,
    }) as Order;

  const tablesById: Record<
    string,
    { id: string; restaurantId: string; tableNumber: string; status: string }
  > = {
    'table-1': {
      id: 'table-1',
      restaurantId: 'rest-1',
      tableNumber: 'T1',
      status: 'active',
    },
    'table-2': {
      id: 'table-2',
      restaurantId: 'rest-2',
      tableNumber: 'T2',
      status: 'active',
    },
  };

  const customersById: Record<string, Partial<Customer>> = {
    'cust-1': {
      id: 'cust-1',
      email: 'cust1@example.com',
      role: 'customer',
      isEmailVerified: true,
    },
    'cust-2': {
      id: 'cust-2',
      email: 'cust2@example.com',
      role: 'customer',
      isEmailVerified: true,
    },
  };

  const staffById: Record<string, Partial<Users>> = {
    'admin-rest-1': {
      id: 'admin-rest-1',
      email: 'admin1@example.com',
      status: UserStatus.ACTIVE,
      isEmailVerified: true,
      restaurantId: 'rest-1',
      role: { code: 'ADMIN' } as Users['role'],
    },
    'admin-rest-2': {
      id: 'admin-rest-2',
      email: 'admin2@example.com',
      status: UserStatus.ACTIVE,
      isEmailVerified: true,
      restaurantId: 'rest-2',
      role: { code: 'ADMIN' } as Users['role'],
    },
    'waiter-rest-1': {
      id: 'waiter-rest-1',
      email: 'waiter1@example.com',
      status: UserStatus.ACTIVE,
      isEmailVerified: true,
      restaurantId: 'rest-1',
      role: { code: 'WAITER' } as Users['role'],
    },
    'super-admin': {
      id: 'super-admin',
      email: 'super@example.com',
      status: UserStatus.ACTIVE,
      isEmailVerified: true,
      restaurantId: null as unknown as string,
      role: { code: 'SUPER_ADMIN' } as Users['role'],
    },
  };

  const signCustomerToken = (customerId: string) => {
    const customer = customersById[customerId];
    return jwtService.signAsync({
      sub: customerId,
      email: customer.email,
      role: 'customer',
    });
  };

  const signStaffToken = (staffId: string) => {
    const staff = staffById[staffId];
    return jwtService.signAsync({
      sub: staffId,
      email: staff.email,
      permissions: [],
    });
  };

  beforeEach(async () => {
    mockUserRepo = {
      findOne: jest.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve(staffById[where.id] ?? null),
      ),
    };
    mockCustomerRepo = {
      findOne: jest.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve(customersById[where.id] ?? null),
      ),
    };
    mockTableService = {
      verifyQrToken: jest.fn((token: string) => {
        if (token === 'qr-table-1')
          return Promise.resolve(tablesById['table-1']);
        if (token === 'qr-table-2')
          return Promise.resolve(tablesById['table-2']);
        return Promise.resolve(null);
      }),
      findOne: jest.fn((id: string) => Promise.resolve(tablesById[id] ?? null)),
    };

    const cust1Order = makeOrder({
      id: 1,
      orderId: 'order-cust-1',
      restaurantId: 'rest-1',
      table_id: 'table-1',
      customer_id: 'cust-1',
    });
    const guestTable1Order = makeOrder({
      id: 2,
      orderId: 'order-guest-1',
      restaurantId: 'rest-1',
      table_id: 'table-1',
      customer_id: null,
    });
    const rest2Order = makeOrder({
      id: 3,
      orderId: 'order-rest-2',
      restaurantId: 'rest-2',
      table_id: 'table-2',
      customer_id: 'cust-2',
    });

    const ordersById: Record<number, Order> = {
      1: cust1Order,
      2: guestTable1Order,
      3: rest2Order,
    };
    const ordersByOrderId: Record<string, Order> = {
      'order-cust-1': cust1Order,
      'order-guest-1': guestTable1Order,
      'order-rest-2': rest2Order,
    };

    mockOrderService = {
      create: jest.fn((dto) =>
        Promise.resolve(
          makeOrder({
            id: 99,
            orderId: dto.orderId,
            table_id: dto.table_id ?? null,
            customer_id: dto.customer_id ?? null,
          }),
        ),
      ),
      findById: jest.fn((id: number) =>
        Promise.resolve(ordersById[id] ?? cust1Order),
      ),
      findByOrderId: jest.fn((orderId: string) =>
        Promise.resolve(ordersByOrderId[orderId] ?? cust1Order),
      ),
      findByTableId: jest.fn(() =>
        Promise.resolve([cust1Order, guestTable1Order]),
      ),
      findByCustomerId: jest.fn(() => Promise.resolve([cust1Order])),
      getOrderHistory: jest.fn(() => Promise.resolve([cust1Order])),
      update: jest.fn((id: number, dto) =>
        Promise.resolve({ ...(ordersById[id] ?? cust1Order), ...dto }),
      ),
      updateByOrderId: jest.fn((orderId: string, dto) =>
        Promise.resolve({
          ...(ordersByOrderId[orderId] ?? cust1Order),
          ...dto,
        }),
      ),
      markAsPaid: jest.fn((id: number) =>
        Promise.resolve({ ...(ordersById[id] ?? cust1Order), isPaid: true }),
      ),
      markAsPaidByOrderId: jest.fn((orderId: string) =>
        Promise.resolve({
          ...(ordersByOrderId[orderId] ?? cust1Order),
          isPaid: true,
        }),
      ),
      requestBill: jest.fn((id: number) =>
        Promise.resolve(ordersById[id] ?? cust1Order),
      ),
      requestBillByOrderId: jest.fn((orderId: string) =>
        Promise.resolve(ordersByOrderId[orderId] ?? cust1Order),
      ),
      delete: jest.fn(() => Promise.resolve()),
      deleteByOrderId: jest.fn(() => Promise.resolve()),
      getAllOrders: jest.fn(() => Promise.resolve([cust1Order])),
      getTotalRevenue: jest.fn(() => Promise.resolve(120)),
    };

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        PassportModule,
        JwtModule.register({
          secret: jwtSecret,
          signOptions: { expiresIn: '15m' },
        }),
      ],
      controllers: [OrderController],
      providers: [
        { provide: OrderService, useValue: mockOrderService },
        { provide: TableService, useValue: mockTableService },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) =>
              key === 'JWT_SECRET' ? jwtSecret : 'test',
            ),
          },
        },
        { provide: getRepositoryToken(Users), useValue: mockUserRepo },
        { provide: getRepositoryToken(Customer), useValue: mockCustomerRepo },
        CustomerJwtStrategy,
        AdminJwtStrategy,
        CustomerJwtAuthGuard,
        AdminGuard,
        OrderAuthGuard,
        OrderOwnershipGuard,
      ],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();

    jwtService = moduleFixture.get<JwtService>(JwtService);
  });

  afterEach(async () => {
    await app.close();
  });

  const validCreateOrderBody = {
    orderId: 'order-new-1',
    table_id: 'table-1',
    tableNumber: 'T1',
    items: [
      {
        id: 'item-1',
        menuItemId: 'menu-1',
        menuItemName: 'Pho',
        quantity: 1,
        unitPrice: 12,
        totalPrice: 12,
      },
    ],
    subtotal: 12,
    tax: 1.2,
    total: 13.2,
  };

  describe('Unauthenticated requests fail with 401', () => {
    it.each([
      ['post', '/api/orders'],
      ['get', '/api/orders'],
      ['get', '/api/orders/revenue/total'],
      ['get', '/api/orders/1'],
      ['get', '/api/orders/by-orderId/order-cust-1'],
      ['get', '/api/orders/table/table-1'],
      ['get', '/api/orders/customer/cust-1'],
      ['get', '/api/orders/history/cust-1'],
      ['put', '/api/orders/1'],
      ['put', '/api/orders/by-orderId/order-cust-1'],
      ['put', '/api/orders/1/mark-paid'],
      ['put', '/api/orders/by-orderId/order-cust-1/mark-paid'],
      ['put', '/api/orders/1/request-bill'],
      ['put', '/api/orders/by-orderId/order-cust-1/request-bill'],
      ['delete', '/api/orders/1'],
    ] as const)('rejects unauthenticated %s %s', async (method, path) => {
      await request(app.getHttpServer())[method](path).expect(401);
    });

    it('rejects invalid bearer token and invalid table token', async () => {
      await request(app.getHttpServer())
        .get('/api/orders/1')
        .set('Authorization', 'Bearer tampered.jwt.token')
        .expect(401);

      await request(app.getHttpServer())
        .get('/api/orders/by-orderId/order-guest-1')
        .set('X-Table-Token', 'invalid-qr-token')
        .expect(401);
    });
  });

  describe('Customer ownership checks', () => {
    it('enforces customer_id on order creation and blocks spoofing', async () => {
      const cust1Token = await signCustomerToken('cust-1');

      const res = await request(app.getHttpServer())
        .post('/api/orders')
        .set('Authorization', `Bearer ${cust1Token}`)
        .send(validCreateOrderBody)
        .expect(201);

      expect(res.body.success).toBe(true);
      expect(mockOrderService.create).toHaveBeenCalledWith(
        expect.objectContaining({ customer_id: 'cust-1' }),
        undefined,
      );

      await request(app.getHttpServer())
        .post('/api/orders')
        .set('Authorization', `Bearer ${cust1Token}`)
        .send({ ...validCreateOrderBody, customer_id: 'cust-2' })
        .expect(403);
    });

    it('allows customer to access own orders and blocks accessing another customer orders', async () => {
      const cust1Token = await signCustomerToken('cust-1');
      const cust2Token = await signCustomerToken('cust-2');

      await request(app.getHttpServer())
        .get('/api/orders/1')
        .set('Authorization', `Bearer ${cust1Token}`)
        .expect(200);

      await request(app.getHttpServer())
        .get('/api/orders/by-orderId/order-cust-1')
        .set('Authorization', `Bearer ${cust1Token}`)
        .expect(200);

      await request(app.getHttpServer())
        .get('/api/orders/history/cust-1')
        .set('Authorization', `Bearer ${cust1Token}`)
        .expect(200);

      await request(app.getHttpServer())
        .put('/api/orders/by-orderId/order-cust-1/request-bill')
        .set('Authorization', `Bearer ${cust1Token}`)
        .expect(200);

      await request(app.getHttpServer())
        .put('/api/orders/by-orderId/order-cust-1/mark-paid')
        .set('Authorization', `Bearer ${cust1Token}`)
        .send({ paymentMethod: 'cash' })
        .expect(200);

      // Customer 2 cannot read, bill, pay, or fetch history of Customer 1
      await request(app.getHttpServer())
        .get('/api/orders/1')
        .set('Authorization', `Bearer ${cust2Token}`)
        .expect(403);

      await request(app.getHttpServer())
        .get('/api/orders/by-orderId/order-cust-1')
        .set('Authorization', `Bearer ${cust2Token}`)
        .expect(403);

      await request(app.getHttpServer())
        .put('/api/orders/by-orderId/order-cust-1/request-bill')
        .set('Authorization', `Bearer ${cust2Token}`)
        .expect(403);

      await request(app.getHttpServer())
        .put('/api/orders/by-orderId/order-cust-1/mark-paid')
        .set('Authorization', `Bearer ${cust2Token}`)
        .send({ paymentMethod: 'cash' })
        .expect(403);

      await request(app.getHttpServer())
        .get('/api/orders/customer/cust-1')
        .set('Authorization', `Bearer ${cust2Token}`)
        .expect(403);

      await request(app.getHttpServer())
        .get('/api/orders/history/cust-1')
        .set('Authorization', `Bearer ${cust2Token}`)
        .expect(403);
    });

    it('blocks customers from staff-only order management endpoints', async () => {
      const cust1Token = await signCustomerToken('cust-1');

      await request(app.getHttpServer())
        .get('/api/orders')
        .set('Authorization', `Bearer ${cust1Token}`)
        .expect(403);

      await request(app.getHttpServer())
        .get('/api/orders/revenue/total')
        .set('Authorization', `Bearer ${cust1Token}`)
        .expect(403);

      await request(app.getHttpServer())
        .put('/api/orders/1')
        .set('Authorization', `Bearer ${cust1Token}`)
        .send({ guestName: 'Tamper' })
        .expect(403);

      await request(app.getHttpServer())
        .delete('/api/orders/1')
        .set('Authorization', `Bearer ${cust1Token}`)
        .expect(403);
    });
  });

  describe('Guest table QR session checks', () => {
    it('allows guest with valid table token to create and manage guest orders on that table', async () => {
      await request(app.getHttpServer())
        .post('/api/orders')
        .set('X-Table-Token', 'qr-table-1')
        .send(validCreateOrderBody)
        .expect(201);

      const tableOrdersRes = await request(app.getHttpServer())
        .get('/api/orders/table/table-1')
        .set('X-Table-Token', 'qr-table-1')
        .expect(200);

      // Should only include guest orders (customer_id === null), not cust-1's order
      expect(tableOrdersRes.body.data).toHaveLength(1);
      expect(tableOrdersRes.body.data[0].orderId).toBe('order-guest-1');

      await request(app.getHttpServer())
        .put('/api/orders/by-orderId/order-guest-1/request-bill')
        .set('X-Table-Token', 'qr-table-1')
        .expect(200);

      await request(app.getHttpServer())
        .put('/api/orders/by-orderId/order-guest-1/mark-paid')
        .set('X-Table-Token', 'qr-table-1')
        .send({ paymentMethod: 'cash' })
        .expect(200);
    });

    it('blocks guest from accessing customer orders, mismatched tables, or staff routes', async () => {
      await request(app.getHttpServer())
        .post('/api/orders')
        .set('X-Table-Token', 'qr-table-1')
        .send({ ...validCreateOrderBody, customer_id: 'cust-1' })
        .expect(403);

      await request(app.getHttpServer())
        .post('/api/orders')
        .set('X-Table-Token', 'qr-table-1')
        .send({ ...validCreateOrderBody, table_id: 'table-2' })
        .expect(403);

      await request(app.getHttpServer())
        .get('/api/orders/by-orderId/order-cust-1')
        .set('X-Table-Token', 'qr-table-1')
        .expect(403);

      await request(app.getHttpServer())
        .get('/api/orders/table/table-2')
        .set('X-Table-Token', 'qr-table-1')
        .expect(403);

      await request(app.getHttpServer())
        .get('/api/orders/history/cust-1')
        .set('X-Table-Token', 'qr-table-1')
        .expect(401);

      await request(app.getHttpServer())
        .delete('/api/orders/2')
        .set('X-Table-Token', 'qr-table-1')
        .expect(401);
    });
  });

  describe('Staff role and restaurant tenant isolation', () => {
    it('scopes staff access to their own restaurant and blocks cross-restaurant access', async () => {
      const adminRest1 = await signStaffToken('admin-rest-1');
      const adminRest2 = await signStaffToken('admin-rest-2');
      const waiterRest1 = await signStaffToken('waiter-rest-1');
      const superAdmin = await signStaffToken('super-admin');

      await request(app.getHttpServer())
        .get('/api/orders')
        .set('Authorization', `Bearer ${adminRest1}`)
        .expect(200);
      expect(mockOrderService.getAllOrders).toHaveBeenCalledWith(
        0,
        10,
        'rest-1',
      );

      await request(app.getHttpServer())
        .get('/api/orders/revenue/total')
        .set('Authorization', `Bearer ${adminRest1}`)
        .expect(200);
      expect(mockOrderService.getTotalRevenue).toHaveBeenCalledWith('rest-1');

      // Waiter cannot view total revenue or delete orders
      await request(app.getHttpServer())
        .get('/api/orders/revenue/total')
        .set('Authorization', `Bearer ${waiterRest1}`)
        .expect(403);

      await request(app.getHttpServer())
        .delete('/api/orders/1')
        .set('Authorization', `Bearer ${waiterRest1}`)
        .expect(403);

      // Admin of rest-1 can update & delete rest-1 order
      await request(app.getHttpServer())
        .put('/api/orders/1')
        .set('Authorization', `Bearer ${adminRest1}`)
        .send({ guestName: 'Updated' })
        .expect(200);

      await request(app.getHttpServer())
        .delete('/api/orders/1')
        .set('Authorization', `Bearer ${adminRest1}`)
        .expect(200);

      await request(app.getHttpServer())
        .delete('/api/orders/by-orderId/order-cust-1')
        .set('Authorization', `Bearer ${adminRest1}`)
        .expect(200);
      expect(mockOrderService.deleteByOrderId).toHaveBeenCalledWith(
        'order-cust-1',
      );

      // Admin of rest-2 cannot read, update, mark-paid, delete, or view table of rest-1
      await request(app.getHttpServer())
        .get('/api/orders/1')
        .set('Authorization', `Bearer ${adminRest2}`)
        .expect(403);

      await request(app.getHttpServer())
        .put('/api/orders/1')
        .set('Authorization', `Bearer ${adminRest2}`)
        .send({ guestName: 'Cross-tenant' })
        .expect(403);

      await request(app.getHttpServer())
        .delete('/api/orders/1')
        .set('Authorization', `Bearer ${adminRest2}`)
        .expect(403);

      await request(app.getHttpServer())
        .get('/api/orders/table/table-1')
        .set('Authorization', `Bearer ${adminRest2}`)
        .expect(403);

      // Super admin can access cross-restaurant orders and unscoped revenue
      await request(app.getHttpServer())
        .get('/api/orders/1')
        .set('Authorization', `Bearer ${superAdmin}`)
        .expect(200);

      await request(app.getHttpServer())
        .get('/api/orders/revenue/total')
        .set('Authorization', `Bearer ${superAdmin}`)
        .expect(200);
      expect(mockOrderService.getTotalRevenue).toHaveBeenLastCalledWith(
        undefined,
      );
    });
  });
});
