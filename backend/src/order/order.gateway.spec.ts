import { ConfigService } from '@nestjs/config';
import jwt from 'jsonwebtoken';
import { Namespace, Socket } from 'socket.io';
import { Repository } from 'typeorm';
import { Customer } from '../customer-auth/entities/customer.schema';
import { TableService } from '../table/table.service';
import { UserStatus, Users } from '../users/entities/user.schema';
import { Order } from './entities/order.entity';
import { OrderService } from './order.service';
import { OrderGateway } from './order.gateway';

describe('OrderGateway access control', () => {
  const secret = 'socket-test-secret';
  let gateway: OrderGateway;
  let userRepository: { findOne: jest.Mock };
  let customerRepository: { findOne: jest.Mock };
  let orderService: { findByOrderId: jest.Mock };
  let tableService: { verifyQrToken: jest.Mock };
  let namespaceUse: jest.Mock;

  const createSocket = (auth: Record<string, unknown> = {}) =>
    ({
      id: 'socket-1',
      handshake: { auth, headers: {} },
      data: {},
      emit: jest.fn(),
      join: jest.fn().mockResolvedValue(undefined),
      leave: jest.fn().mockResolvedValue(undefined),
    }) as unknown as Socket;

  const authenticate = async (socket: Socket): Promise<Error | undefined> => {
    const middleware = namespaceUse.mock.calls[0][0] as (
      socket: Socket,
      next: (error?: Error) => void,
    ) => void;
    return new Promise((resolve) => middleware(socket, resolve));
  };

  const makeAccessToken = (sub: string, role: string) =>
    jwt.sign({ sub, role }, secret, { expiresIn: '1h' });

  beforeEach(() => {
    userRepository = { findOne: jest.fn() };
    customerRepository = { findOne: jest.fn() };
    orderService = { findByOrderId: jest.fn() };
    tableService = { verifyQrToken: jest.fn() };
    namespaceUse = jest.fn();
    gateway = new OrderGateway(
      userRepository as unknown as Repository<Users>,
      customerRepository as unknown as Repository<Customer>,
      orderService as unknown as OrderService,
      tableService as unknown as TableService,
      { get: jest.fn().mockReturnValue(secret) } as unknown as ConfigService,
    );
    gateway.afterInit({ use: namespaceUse } as unknown as Namespace);
  });

  it('rejects sockets without a JWT or valid table token', async () => {
    const socket = createSocket();

    await expect(authenticate(socket)).resolves.toEqual(
      expect.objectContaining({ message: 'Authentication required' }),
    );
  });

  it('allows staff into only their assigned restaurant room', async () => {
    userRepository.findOne.mockResolvedValue({
      id: 'admin-1',
      role: { code: 'ADMIN' },
      restaurantId: 'restaurant-1',
      status: UserStatus.ACTIVE,
      isEmailVerified: true,
    });
    const socket = createSocket({
      token: makeAccessToken('admin-1', 'ADMIN'),
    });

    await expect(authenticate(socket)).resolves.toBeUndefined();
    await gateway.handleJoinRestaurant(socket, {
      restaurantId: 'restaurant-2',
    });
    expect(socket.join).not.toHaveBeenCalled();

    await gateway.handleJoinRestaurant(socket, {
      restaurantId: 'restaurant-1',
    });
    expect(socket.join).toHaveBeenCalledWith('restaurant-restaurant-1');
    expect(socket.emit).toHaveBeenCalledWith('joined-restaurant', {
      restaurantId: 'restaurant-1',
    });
  });

  it('restricts order subscriptions to the authenticated user or restaurant', async () => {
    userRepository.findOne.mockResolvedValue({
      id: 'admin-1',
      role: { code: 'ADMIN' },
      restaurantId: 'restaurant-1',
      status: UserStatus.ACTIVE,
      isEmailVerified: true,
    });
    const socket = createSocket({
      token: makeAccessToken('admin-1', 'ADMIN'),
    });
    await authenticate(socket);

    orderService.findByOrderId.mockResolvedValue({
      orderId: 'order-1',
      restaurantId: 'restaurant-2',
      customer_id: null,
      table_id: 'table-1',
    } as Order);
    await gateway.handleSubscribe(socket, { orderId: 'order-1' });
    expect(socket.join).not.toHaveBeenCalled();

    orderService.findByOrderId.mockResolvedValue({
      orderId: 'order-1',
      restaurantId: 'restaurant-1',
      customer_id: null,
      table_id: 'table-1',
    } as Order);
    await gateway.handleSubscribe(socket, { orderId: 'order-1' });
    expect(socket.join).toHaveBeenCalledWith('order-order-1');
    expect(socket.emit).toHaveBeenCalledWith('subscribed', {
      orderId: 'order-1',
    });
  });

  it('allows a QR guest to subscribe only to guest orders at that table', async () => {
    tableService.verifyQrToken.mockResolvedValue({
      id: 'table-1',
      restaurantId: 'restaurant-1',
      status: 'active',
    });
    const socket = createSocket({ tableToken: 'valid-table-token' });
    await expect(authenticate(socket)).resolves.toBeUndefined();

    orderService.findByOrderId.mockResolvedValue({
      orderId: 'order-1',
      customer_id: null,
      table_id: 'table-2',
    } as Order);
    await gateway.handleSubscribe(socket, { orderId: 'order-1' });
    expect(socket.join).not.toHaveBeenCalled();

    orderService.findByOrderId.mockResolvedValue({
      orderId: 'order-1',
      customer_id: null,
      table_id: 'table-1',
    } as Order);
    await gateway.handleSubscribe(socket, { orderId: 'order-1' });
    expect(socket.join).toHaveBeenCalledWith('order-order-1');
  });

  it('broadcasts assistance:requested and clears on resolve', () => {
    const emit = jest.fn();
    gateway.server = {
      to: jest.fn().mockReturnValue({ emit }),
    } as any;

    const req = {
      id: 'assist-1',
      restaurantId: 'restaurant-1',
      tableId: 'table-1',
      tableNumber: 'T1',
      type: 'CALL_WAITER',
      status: 'PENDING',
    } as any;

    gateway.broadcastAssistanceRequested(req);
    expect(gateway.server.to).toHaveBeenCalledWith([
      'restaurant-restaurant-1',
      'table-table-1',
    ]);
    expect(emit).toHaveBeenCalledWith(
      'assistance:requested',
      expect.objectContaining({ id: 'assist-1', tableNumber: 'T1' }),
    );

    emit.mockClear();
    gateway.broadcastAssistanceUpdated({ ...req, status: 'RESOLVED' });
    expect(emit).toHaveBeenCalledWith(
      'assistance:updated',
      expect.objectContaining({ id: 'assist-1', status: 'RESOLVED' }),
    );
    expect(emit).toHaveBeenCalledWith(
      'assistance:resolved',
      expect.objectContaining({ id: 'assist-1', status: 'RESOLVED' }),
    );
    expect(emit).toHaveBeenCalledWith(
      'assistance:cleared',
      expect.objectContaining({ id: 'assist-1', status: 'RESOLVED' }),
    );
  });
});
