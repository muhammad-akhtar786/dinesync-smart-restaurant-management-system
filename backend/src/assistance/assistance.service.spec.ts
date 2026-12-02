import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Repository } from 'typeorm';
import { AssistanceService } from './assistance.service';
import {
  AssistanceRequest,
  AssistanceRequestStatus,
  AssistanceRequestType,
} from './entities/assistance-request.entity';
import { Table } from '../table/entities/table.entity';

describe('AssistanceService', () => {
  let service: AssistanceService;
  let assistanceRepo: jest.Mocked<Repository<AssistanceRequest>>;
  let tableRepo: jest.Mocked<Repository<Table>>;

  beforeEach(() => {
    assistanceRepo = {
      create: jest.fn((data) => ({ id: 'assist-1', ...data }) as AssistanceRequest),
      save: jest.fn((entity) => Promise.resolve(entity as AssistanceRequest)),
      find: jest.fn(),
      findOne: jest.fn(),
    } as unknown as jest.Mocked<Repository<AssistanceRequest>>;

    tableRepo = {
      findOne: jest.fn(),
    } as unknown as jest.Mocked<Repository<Table>>;

    service = new AssistanceService(assistanceRepo, tableRepo);
  });

  it('creates a customer assistance request scoped to the table restaurant', async () => {
    tableRepo.findOne.mockResolvedValue({
      id: 'table-1',
      restaurantId: 'rest-1',
      tableNumber: 'T1',
    } as Table);

    const created = await service.createRequest(
      {
        tableId: 'table-1',
        type: AssistanceRequestType.CALL_WAITER,
        message: 'Need extra napkins',
      },
      { type: 'customer', user: { userId: 'cust-1' } as any },
    );

    expect(created.restaurantId).toBe('rest-1');
    expect(created.tableNumber).toBe('T1');
    expect(created.customerId).toBe('cust-1');
    expect(created.status).toBe(AssistanceRequestStatus.PENDING);
  });

  it('rejects guest request when table session does not match tableId', async () => {
    await expect(
      service.createRequest(
        { tableId: 'table-2' },
        {
          type: 'guest',
          tableSession: {
            tableId: 'table-1',
            restaurantId: 'rest-1',
            tableNumber: 'T1',
          },
        },
        { tableId: 'table-1', restaurantId: 'rest-1', tableNumber: 'T1' },
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('acknowledges and resolves assistance requests within the restaurant', async () => {
    const pendingReq = {
      id: 'assist-1',
      restaurantId: 'rest-1',
      tableId: 'table-1',
      status: AssistanceRequestStatus.PENDING,
    } as AssistanceRequest;

    assistanceRepo.findOne.mockResolvedValue(pendingReq);

    const acknowledged = await service.acknowledgeRequest(
      'assist-1',
      'rest-1',
      'waiter-1',
    );
    expect(acknowledged.status).toBe(AssistanceRequestStatus.ACKNOWLEDGED);
    expect(acknowledged.acknowledgedBy).toBe('waiter-1');

    const resolved = await service.resolveRequest(
      'assist-1',
      'rest-1',
      'waiter-1',
    );
    expect(resolved.status).toBe(AssistanceRequestStatus.RESOLVED);
    expect(resolved.resolvedBy).toBe('waiter-1');
  });

  it('throws NotFoundException for cross-restaurant acknowledge/resolve and BadRequestException on resolved acknowledge', async () => {
    assistanceRepo.findOne.mockResolvedValueOnce(null);
    await expect(
      service.acknowledgeRequest('assist-1', 'rest-2', 'waiter-2'),
    ).rejects.toThrow(NotFoundException);

    assistanceRepo.findOne.mockResolvedValueOnce({
      id: 'assist-1',
      restaurantId: 'rest-1',
      status: AssistanceRequestStatus.RESOLVED,
    } as AssistanceRequest);
    await expect(
      service.acknowledgeRequest('assist-1', 'rest-1', 'waiter-1'),
    ).rejects.toThrow(BadRequestException);
  });
});
