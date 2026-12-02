import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  AssistanceRequest,
  AssistanceRequestStatus,
  AssistanceRequestType,
} from './entities/assistance-request.entity';
import { CreateAssistanceDto } from './dto/create-assistance.dto';
import { Table } from '../table/entities/table.entity';
import { OrderGateway } from '../order/order.gateway';
import { NotificationsService } from '../notifications/notifications.service';
import { CustomerNotificationType } from '../notifications/entities/customer-notification.entity';
import type {
  OrderAuthContext,
  TableSession,
} from '../order/decorators/order-access.decorator';

@Injectable()
export class AssistanceService {
  constructor(
    @InjectRepository(AssistanceRequest)
    private readonly assistanceRepository: Repository<AssistanceRequest>,
    @InjectRepository(Table)
    private readonly tableRepository: Repository<Table>,
    @Optional()
    private readonly orderGateway?: OrderGateway,
    @Optional()
    private readonly notificationsService?: NotificationsService,
  ) {}

  async createRequest(
    dto: CreateAssistanceDto,
    auth: OrderAuthContext,
    tableSession?: TableSession,
  ): Promise<AssistanceRequest> {
    if (auth.type === 'guest') {
      if (!tableSession || tableSession.tableId !== dto.tableId) {
        throw new ForbiddenException(
          'Guest table session does not match requested table',
        );
      }
    }

    const table = await this.tableRepository.findOne({
      where: { id: dto.tableId },
    });

    if (!table) {
      throw new NotFoundException('Table not found');
    }

    if (
      auth.type === 'staff' &&
      auth.user.role?.toUpperCase() !== 'SUPER_ADMIN' &&
      auth.user.restaurantId !== table.restaurantId
    ) {
      throw new ForbiddenException(
        'Cannot create assistance request for another restaurant',
      );
    }

    const request = this.assistanceRepository.create({
      restaurantId: table.restaurantId,
      tableId: table.id,
      tableNumber: table.tableNumber || dto.tableNumber,
      customerId: auth.type === 'customer' ? auth.user.userId : null,
      guestName: dto.guestName ?? null,
      type: dto.type ?? AssistanceRequestType.CALL_WAITER,
      message: dto.message ?? null,
      status: AssistanceRequestStatus.PENDING,
    });

    const saved = await this.assistanceRepository.save(request);
    this.orderGateway?.broadcastAssistanceRequested(saved);
    return saved;
  }

  async getRestaurantRequests(
    restaurantId: string,
    status?: AssistanceRequestStatus,
  ): Promise<AssistanceRequest[]> {
    if (!restaurantId) {
      throw new BadRequestException('Restaurant context is required');
    }

    const where: Partial<AssistanceRequest> = { restaurantId };
    if (status) {
      where.status = status;
    }

    return this.assistanceRepository.find({
      where,
      order: { createdAt: 'DESC' },
    });
  }

  async acknowledgeRequest(
    id: string,
    restaurantId: string,
    staffUserId: string,
  ): Promise<AssistanceRequest> {
    const request = await this.findScopedRequestOrThrow(id, restaurantId);

    if (request.status === AssistanceRequestStatus.RESOLVED) {
      throw new BadRequestException(
        'Cannot acknowledge an already resolved request',
      );
    }

    if (request.status === AssistanceRequestStatus.PENDING) {
      request.status = AssistanceRequestStatus.ACKNOWLEDGED;
      request.acknowledgedBy = staffUserId;
      request.acknowledgedAt = new Date();
    }

    const saved = await this.assistanceRepository.save(request);
    this.orderGateway?.broadcastAssistanceUpdated(saved);
    await this.notificationsService?.createNotification({
      customerId: saved.customerId,
      tableId: saved.tableId,
      restaurantId: saved.restaurantId,
      assistanceRequestId: saved.id,
      type: CustomerNotificationType.ASSISTANCE_ACKNOWLEDGED,
      title: 'Assistance On The Way',
      message: `A staff member acknowledged your request for Table ${saved.tableNumber || ''}.`.trim(),
    });
    return saved;
  }

  async resolveRequest(
    id: string,
    restaurantId: string,
    staffUserId: string,
  ): Promise<AssistanceRequest> {
    const request = await this.findScopedRequestOrThrow(id, restaurantId);

    if (request.status !== AssistanceRequestStatus.RESOLVED) {
      request.status = AssistanceRequestStatus.RESOLVED;
      if (!request.acknowledgedAt) {
        request.acknowledgedBy = staffUserId;
        request.acknowledgedAt = new Date();
      }
      request.resolvedBy = staffUserId;
      request.resolvedAt = new Date();
    }

    const saved = await this.assistanceRepository.save(request);
    this.orderGateway?.broadcastAssistanceUpdated(saved);
    await this.notificationsService?.createNotification({
      customerId: saved.customerId,
      tableId: saved.tableId,
      restaurantId: saved.restaurantId,
      assistanceRequestId: saved.id,
      type: CustomerNotificationType.ASSISTANCE_RESOLVED,
      title: 'Assistance Resolved',
      message: `Your assistance request for Table ${saved.tableNumber || ''} has been resolved.`.trim(),
    });
    return saved;
  }

  private async findScopedRequestOrThrow(
    id: string,
    restaurantId: string,
  ): Promise<AssistanceRequest> {
    if (!restaurantId) {
      throw new BadRequestException('Restaurant context is required');
    }

    const request = await this.assistanceRepository.findOne({
      where: { id, restaurantId },
    });

    if (!request) {
      throw new NotFoundException('Assistance request not found');
    }

    return request;
  }
}
