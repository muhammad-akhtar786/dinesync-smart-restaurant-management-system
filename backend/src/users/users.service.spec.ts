import { BadRequestException, NotFoundException } from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { UsersService } from './users.service';
import { Users, UserStatus } from './entities/user.schema';
import { UserCredentials } from './entities/user-credentials.schema';
import { Role } from './entities/role.schema';
import { Table } from '../table/entities/table.entity';
import { Customer } from '../customer-auth/entities/customer.schema';
import { Order } from '../order/entities/order.entity';

describe('UsersService', () => {
  let service: UsersService;
  let usersRepo: jest.Mocked<Repository<Users>>;
  let credentialsRepo: jest.Mocked<Repository<UserCredentials>>;
  let roleRepo: jest.Mocked<Repository<Role>>;
  let tableRepo: jest.Mocked<Repository<Table>>;
  let customerRepo: jest.Mocked<Repository<Customer>>;
  let orderRepo: jest.Mocked<Repository<Order>>;
  let dataSource: { createQueryRunner: jest.Mock };
  let queryRunner: {
    connect: jest.Mock;
    startTransaction: jest.Mock;
    commitTransaction: jest.Mock;
    rollbackTransaction: jest.Mock;
    release: jest.Mock;
    manager: { save: jest.Mock };
  };

  beforeEach(() => {
    usersRepo = {
      findOne: jest.fn(),
      create: jest.fn((data) => ({ id: 'staff-1', ...data }) as Users),
      save: jest.fn((user) => Promise.resolve(user as Users)),
      update: jest.fn().mockResolvedValue({ affected: 1 }),
      createQueryBuilder: jest.fn(),
    } as unknown as jest.Mocked<Repository<Users>>;

    credentialsRepo = {
      create: jest.fn((data) => data as UserCredentials),
      update: jest.fn().mockResolvedValue({ affected: 1 }),
    } as unknown as jest.Mocked<Repository<UserCredentials>>;

    roleRepo = {
      findOne: jest.fn(),
    } as unknown as jest.Mocked<Repository<Role>>;

    tableRepo = {
      update: jest.fn().mockResolvedValue({ affected: 1 }),
    } as unknown as jest.Mocked<Repository<Table>>;

    queryRunner = {
      connect: jest.fn().mockResolvedValue(undefined),
      startTransaction: jest.fn().mockResolvedValue(undefined),
      commitTransaction: jest.fn().mockResolvedValue(undefined),
      rollbackTransaction: jest.fn().mockResolvedValue(undefined),
      release: jest.fn().mockResolvedValue(undefined),
      manager: {
        save: jest.fn().mockResolvedValue(undefined),
      },
    };

    dataSource = {
      createQueryRunner: jest.fn().mockReturnValue(queryRunner),
    };

    customerRepo = {
      findOne: jest.fn(),
      update: jest.fn().mockResolvedValue({ affected: 1 }),
      createQueryBuilder: jest.fn(),
    } as unknown as jest.Mocked<Repository<Customer>>;

    orderRepo = {
      find: jest.fn().mockResolvedValue([]),
      findOne: jest.fn(),
    } as unknown as jest.Mocked<Repository<Order>>;

    service = new UsersService(
      usersRepo,
      credentialsRepo,
      roleRepo,
      tableRepo,
      dataSource as unknown as DataSource,
      customerRepo,
      orderRepo,
    );
  });

  it('binds created waiter to authenticated restaurantId', async () => {
    usersRepo.findOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: 'staff-1',
        email: 'waiter@test.com',
        restaurantId: 'rest-1',
        role: { code: 'WAITER' },
      } as Users);
    roleRepo.findOne.mockResolvedValue({ id: 'role-waiter', code: 'WAITER' } as Role);

    const created = await service.createWaiter(
      {
        email: 'waiter@test.com',
        full_name: 'Waiter One',
        password: 'Password123',
      },
      'rest-1',
    );

    expect(usersRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'waiter@test.com',
        restaurantId: 'rest-1',
        role_id: 'role-waiter',
      }),
    );
    expect(created.restaurantId).toBe('rest-1');
  });

  it('binds created kitchen staff to authenticated restaurantId', async () => {
    usersRepo.findOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: 'staff-2',
        email: 'kitchen@test.com',
        restaurantId: 'rest-2',
        role: { code: 'KITCHEN' },
      } as Users);
    roleRepo.findOne.mockResolvedValue({ id: 'role-kitchen', code: 'KITCHEN' } as Role);

    const created = await service.createKitchenStaff(
      {
        email: 'kitchen@test.com',
        full_name: 'Chef One',
        password: 'Password123',
      },
      'rest-2',
    );

    expect(usersRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'kitchen@test.com',
        restaurantId: 'rest-2',
        role_id: 'role-kitchen',
      }),
    );
    expect(created.restaurantId).toBe('rest-2');
  });

  it('rejects staff creation when restaurantId is missing', async () => {
    await expect(
      service.createWaiter(
        {
          email: 'waiter@test.com',
          full_name: 'Waiter One',
          password: 'Password123',
        },
        '',
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects updating or deleting staff belonging to another restaurant', async () => {
    usersRepo.findOne.mockResolvedValue(null);

    await expect(
      service.updateWaiter('waiter-other', { full_name: 'New' }, 'rest-1'),
    ).rejects.toThrow(NotFoundException);

    expect(usersRepo.findOne).toHaveBeenCalledWith({
      where: { id: 'waiter-other', restaurantId: 'rest-1' },
      relations: ['role'],
    });

    await expect(
      service.deleteKitchenStaff('kitchen-other', 'rest-1'),
    ).rejects.toThrow(NotFoundException);
  });

  it('scopes waiter deletion and table unassignment to restaurantId', async () => {
    usersRepo.findOne.mockResolvedValue({
      id: 'waiter-1',
      restaurantId: 'rest-1',
      status: UserStatus.ACTIVE,
      role: { code: 'WAITER' },
    } as Users);

    await service.deleteWaiter('waiter-1', 'rest-1');

    expect(usersRepo.update).toHaveBeenCalledWith(
      { id: 'waiter-1', restaurantId: 'rest-1' },
      { status: UserStatus.DELETED },
    );
    expect(tableRepo.update).toHaveBeenCalledWith(
      { waiter_id: 'waiter-1', restaurantId: 'rest-1' },
      { waiter_id: null },
    );
  });

  it('returns customer details scoped to restaurant orders and toggles customer status', async () => {
    orderRepo.find.mockResolvedValue([
      {
        id: 1,
        orderId: 'ORD-1',
        tableNumber: 'T1',
        status: 'completed',
        total: 50,
        isPaid: true,
        createdAt: new Date(),
      } as unknown as Order,
    ]);
    customerRepo.findOne.mockResolvedValue({
      id: 'cust-1',
      email: 'cust@test.com',
      firstName: 'Alice',
      lastName: 'Smith',
      status: 'ACTIVE',
      isEmailVerified: true,
    } as Customer);

    const detail = await service.getCustomerById('cust-1', 'rest-1');
    expect(detail.ordersCount).toBe(1);
    expect(detail.totalSpent).toBe(50);

    orderRepo.findOne.mockResolvedValue({ id: 1 } as Order);
    const toggled = await service.toggleCustomerStatus('cust-1', 'rest-1');
    expect(toggled).toEqual({ id: 'cust-1', status: 'SUSPENDED' });
    expect(customerRepo.update).toHaveBeenCalledWith('cust-1', {
      status: 'SUSPENDED',
    });
  });

  it('rejects customer detail or status toggle for customers without orders in restaurant', async () => {
    orderRepo.find.mockResolvedValue([]);
    await expect(
      service.getCustomerById('cust-other', 'rest-1'),
    ).rejects.toThrow(NotFoundException);

    orderRepo.findOne.mockResolvedValue(null);
    await expect(
      service.toggleCustomerStatus('cust-other', 'rest-1'),
    ).rejects.toThrow(NotFoundException);
  });
});
