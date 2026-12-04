import {
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
  forwardRef,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
} from '@nestjs/websockets';
import { InjectRepository } from '@nestjs/typeorm';
import jwt, { JwtPayload } from 'jsonwebtoken';
import { Namespace, Socket } from 'socket.io';
import { Repository } from 'typeorm';
import { Customer } from '../customer-auth/entities/customer.schema';
import { TableService } from '../table/table.service';
import { UserStatus, Users } from '../users/entities/user.schema';
import { Order } from './entities/order.entity';
import { OrderService } from './order.service';
import {
  AssistanceRequest,
  AssistanceRequestStatus,
} from '../assistance/entities/assistance-request.entity';

type SocketAuth =
  | {
      type: 'staff';
      userId: string;
      role: string;
      restaurantId: string | null;
      tableSession?: {
        tableId: string;
        restaurantId: string;
      };
    }
  | {
      type: 'customer';
      userId: string;
      tableSession?: {
        tableId: string;
        restaurantId: string;
      };
    }
  | {
      type: 'guest';
      tableSession: {
        tableId: string;
        restaurantId: string;
      };
    };

type AuthenticatedSocket = Socket & {
  data: Socket['data'] & { orderAuth?: SocketAuth };
};

@Injectable()
@WebSocketGateway({
  cors: {
    origin: '*',
  },
  namespace: '/orders',
})
export class OrderGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(OrderGateway.name);
  private readonly jwtSecret: string;

  @WebSocketServer()
  server: Namespace;

  private orderSubscriptions = new Map<string, Set<string>>();

  constructor(
    @InjectRepository(Users)
    private readonly userRepository: Repository<Users>,
    @InjectRepository(Customer)
    private readonly customerRepository: Repository<Customer>,
    @Inject(forwardRef(() => OrderService))
    private readonly orderService: OrderService,
    private readonly tableService: TableService,
    configService: ConfigService,
  ) {
    const jwtSecret = configService.get<string>('JWT_SECRET');
    if (!jwtSecret) {
      throw new Error('JWT_SECRET is required');
    }
    this.jwtSecret = jwtSecret;
  }

  afterInit(namespace: Namespace): void {
    namespace.use((client, next) => {
      void this.authenticateSocket(client as AuthenticatedSocket)
        .then((auth) => {
          (client as AuthenticatedSocket).data.orderAuth = auth;
          next();
        })
        .catch((error: unknown) => {
          if (error instanceof UnauthorizedException) {
            this.logger.warn(
              `Rejected unauthenticated order socket ${client.id}`,
            );
          } else {
            this.logger.error(
              `Order socket authentication failed for ${client.id}`,
              error instanceof Error ? error.stack : undefined,
            );
          }
          next(new Error('Authentication required'));
        });
    });
  }

  handleConnection(client: Socket): void {
    this.logger.log(`[OrderGateway] Client connected: ${client.id}`);
  }

  handleDisconnect(client: Socket): void {
    this.logger.log(`[OrderGateway] Client disconnected: ${client.id}`);

    this.orderSubscriptions.forEach((sockets, orderId) => {
      sockets.delete(client.id);
      if (sockets.size === 0) {
        this.orderSubscriptions.delete(orderId);
      }
    });
  }

  @SubscribeMessage('join-restaurant')
  async handleJoinRestaurant(
    client: AuthenticatedSocket,
    data: { restaurantId?: unknown } = {},
  ): Promise<void> {
    const auth = client.data.orderAuth;
    if (
      auth?.type !== 'staff' ||
      !auth.restaurantId ||
      data.restaurantId !== auth.restaurantId
    ) {
      client.emit('error', { message: 'Access denied' });
      return;
    }

    const roomName = `restaurant-${auth.restaurantId}`;
    await client.join(roomName);
    this.logger.log(
      `[OrderGateway] Client ${client.id} joined restaurant room ${roomName}`,
    );
    client.emit('joined-restaurant', { restaurantId: auth.restaurantId });
  }

  @SubscribeMessage('subscribe')
  async handleSubscribe(
    client: AuthenticatedSocket,
    data: { orderId?: unknown } = {},
  ): Promise<void> {
    const orderId =
      typeof data.orderId === 'string' ? data.orderId.trim() : '';
    const auth = client.data.orderAuth;

    if (!orderId || !auth) {
      client.emit('error', { message: 'Access denied' });
      return;
    }

    try {
      const order = await this.orderService.findByOrderId(orderId);
      if (!this.canAccessOrder(auth, order)) {
        client.emit('error', { message: 'Access denied' });
        return;
      }

      await client.join(`order-${orderId}`);
      const sockets = this.orderSubscriptions.get(orderId) ?? new Set<string>();
      sockets.add(client.id);
      this.orderSubscriptions.set(orderId, sockets);
      client.emit('subscribed', { orderId });
    } catch (error) {
      if (error instanceof NotFoundException) {
        this.logger.warn(
          `Order subscription denied for socket ${client.id}`,
        );
      } else {
        this.logger.error(
          `Order subscription failed for socket ${client.id}`,
          error instanceof Error ? error.stack : undefined,
        );
      }
      client.emit('error', { message: 'Order is unavailable' });
    }
  }

  @SubscribeMessage('unsubscribe')
  async handleUnsubscribe(
    client: AuthenticatedSocket,
    data: { orderId?: unknown } = {},
  ): Promise<void> {
    const orderId =
      typeof data.orderId === 'string' ? data.orderId.trim() : '';
    if (!orderId) {
      return;
    }

    await client.leave(`order-${orderId}`);
    const sockets = this.orderSubscriptions.get(orderId);
    sockets?.delete(client.id);
    if (sockets?.size === 0) {
      this.orderSubscriptions.delete(orderId);
    }
  }

  private async authenticateSocket(
    client: AuthenticatedSocket,
  ): Promise<SocketAuth> {
    const handshakeAuth = client.handshake.auth as
      | Record<string, unknown>
      | undefined;
    const bearerHeader = client.handshake.headers.authorization;
    const bearerToken =
      typeof bearerHeader === 'string' && bearerHeader.startsWith('Bearer ')
        ? bearerHeader.slice(7)
        : undefined;
    const accessToken =
      typeof handshakeAuth?.token === 'string'
        ? handshakeAuth.token
        : bearerToken;
    const tableToken =
      typeof handshakeAuth?.tableToken === 'string'
        ? handshakeAuth.tableToken
        : undefined;

    let auth: SocketAuth | undefined;
    if (accessToken) {
      auth = await this.authenticateBearerToken(accessToken);
    }

    if (tableToken) {
      const table = await this.tableService.verifyQrToken(tableToken);
      if (!table || table.status !== 'active') {
        throw new UnauthorizedException('Invalid table session');
      }
      const tableSession = {
        tableId: table.id,
        restaurantId: table.restaurantId,
      };

      if (auth?.type === 'staff' || auth?.type === 'customer') {
        auth.tableSession = tableSession;
      } else {
        auth = { type: 'guest', tableSession };
      }
    }

    if (!auth) {
      throw new UnauthorizedException('Authentication required');
    }

    return auth;
  }

  private async authenticateBearerToken(token: string): Promise<SocketAuth> {
    let payload: JwtPayload;
    try {
      const decoded = jwt.verify(token, this.jwtSecret, {
        algorithms: ['HS256'],
      });
      if (typeof decoded === 'string' || !decoded.sub) {
        throw new UnauthorizedException('Invalid authentication token');
      }
      payload = decoded;
    } catch {
      throw new UnauthorizedException('Invalid authentication token');
    }

    if (String(payload.role).toLowerCase() === 'customer') {
      const customer = await this.customerRepository.findOne({
        where: { id: payload.sub },
      });
      if (!customer) {
        throw new UnauthorizedException('Invalid authentication token');
      }
      return {
        type: 'customer',
        userId: customer.id,
      };
    }

    const user = await this.userRepository.findOne({
      where: { id: payload.sub },
      relations: ['role'],
    });
    if (
      !user ||
      user.status !== UserStatus.ACTIVE ||
      !user.isEmailVerified ||
      !user.role ||
      user.role.code !== payload.role
    ) {
      throw new UnauthorizedException('Invalid authentication token');
    }

    return {
      type: 'staff',
      userId: user.id,
      role: user.role.code,
      restaurantId: user.restaurantId,
    };
  }

  private canAccessOrder(auth: SocketAuth, order: Order): boolean {
    if (auth.type === 'staff') {
      if (auth.role === 'SUPER_ADMIN') {
        return true;
      }
      return Boolean(
        auth.restaurantId && order.restaurantId === auth.restaurantId,
      );
    }

    if (auth.type === 'customer') {
      return (
        order.customer_id === auth.userId ||
        (order.customer_id === null &&
          auth.tableSession?.tableId === order.table_id)
      );
    }

    return (
      order.customer_id === null &&
      order.table_id === auth.tableSession.tableId
    );
  }

  broadcastOrderUpdate(orderId: string, order: Order): void {
    const rooms = [`order-${orderId}`];
    if (order.restaurantId) {
      rooms.push(`restaurant-${order.restaurantId}`);
    }
    this.server.to(rooms).emit('order:updated', {
      orderId,
      order,
      timestamp: new Date().toISOString(),
    });
  }

  broadcastOrderAccepted(orderId: string, order: Order): void {
    const rooms = [`order-${orderId}`];
    if (order.restaurantId) {
      rooms.push(`restaurant-${order.restaurantId}`);
    }
    this.server.to(rooms).emit('order:accepted', {
      orderId,
      order,
      status: 'accepted',
      progress: 15,
      timestamp: new Date().toISOString(),
    });
  }

  broadcastOrderRejected(
    orderId: string,
    order: Order,
    reason: string,
  ): void {
    const rooms = [`order-${orderId}`];
    if (order.restaurantId) {
      rooms.push(`restaurant-${order.restaurantId}`);
    }
    this.server.to(rooms).emit('order:rejected', {
      orderId,
      order,
      reason,
      timestamp: new Date().toISOString(),
    });
  }

  broadcastStatusProgression(
    orderId: string,
    order: Order,
    previousStatus: string,
    newStatus: string,
  ): void {
    const roomName = `order-${orderId}`;
    const restaurantRoomName = `restaurant-${order.restaurantId}`;
    const progressMap: Record<string, number> = {
      pending_acceptance: 0,
      accepted: 25,
      received: 33,
      preparing: 66,
      ready: 100,
      completed: 100,
    };
    const progress = progressMap[newStatus] ?? 0;
    const targetRooms = [roomName];
    if (order.restaurantId) {
      targetRooms.push(restaurantRoomName);
    }

    this.server.to(targetRooms).emit('order:progress', {
      orderId,
      previousStatus,
      newStatus,
      progress,
      order,
      timestamp: new Date().toISOString(),
    });

    if (newStatus === 'received' && order.restaurantId) {
      this.server.to(restaurantRoomName).emit('kitchen:neworder', {
        orderId,
        order,
        timestamp: new Date().toISOString(),
      });
    }
  }

  broadcastNewOrder(order: Order): void {
    if (order.restaurantId) {
      this.server.to(`restaurant-${order.restaurantId}`).emit('order:created', {
        orderId: order.orderId,
        order,
        timestamp: new Date().toISOString(),
      });
    } else {
      this.logger.warn(
        `[OrderGateway] Order ${order.orderId} has no restaurant ID; broadcast skipped`,
      );
    }
  }

  emitPaymentConfirmed(params: {
    orderId: string;
    paymentId: string;
    restaurantId?: string | null;
  }): void {
    const rooms = [`order-${params.orderId}`];
    if (params.restaurantId) {
      rooms.push(`restaurant-${params.restaurantId}`);
    }
    this.server.to(rooms).emit('payment_confirmed', {
      orderId: params.orderId,
      paymentId: params.paymentId,
      paymentStatus: 'PAID',
      timestamp: new Date().toISOString(),
    });
  }

  broadcastAssistanceRequested(request: AssistanceRequest): void {
    if (!this.server || !request.restaurantId) {
      return;
    }
    const payload = {
      id: request.id,
      request,
      tableId: request.tableId,
      tableNumber: request.tableNumber,
      restaurantId: request.restaurantId,
      type: request.type,
      status: request.status,
      timestamp: new Date().toISOString(),
    };
    this.server
      .to([`restaurant-${request.restaurantId}`, `table-${request.tableId}`])
      .emit('assistance:requested', payload);
  }

  broadcastAssistanceUpdated(request: AssistanceRequest): void {
    if (!this.server || !request.restaurantId) {
      return;
    }
    const rooms = [
      `restaurant-${request.restaurantId}`,
      `table-${request.tableId}`,
    ];
    const payload = {
      id: request.id,
      request,
      tableId: request.tableId,
      tableNumber: request.tableNumber,
      restaurantId: request.restaurantId,
      status: request.status,
      timestamp: new Date().toISOString(),
    };

    this.server.to(rooms).emit('assistance:updated', payload);

    if (request.status === AssistanceRequestStatus.ACKNOWLEDGED) {
      this.server.to(rooms).emit('assistance:acknowledged', payload);
    } else if (request.status === AssistanceRequestStatus.RESOLVED) {
      this.server.to(rooms).emit('assistance:resolved', payload);
      this.server.to(rooms).emit('assistance:cleared', payload);
    }
  }
}
