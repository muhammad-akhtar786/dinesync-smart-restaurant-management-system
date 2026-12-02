import { BadRequestException, NotFoundException } from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { UsersService } from './users.service';
import { Users, UserStatus } from './entities/user.schema';
import { UserCredentials } from './entities/user-credentials.schema';
import { Role } from './entities/role.schema';
import { Table } from '../table/entities/table.entity';

describe('UsersService', () => {
  let service: UsersService;
  let usersRepo: jest.Mocked<Repository<Users>>;
  let credentialsRepo: jest.Mocked<Repository<UserCredentials>>;
  let roleRepo: jest.Mocked<Repository<Role>>;
  let tableRepo: jest.Mocked<Repository<Table>>;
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

    service = new UsersService(
      usersRepo,
      credentialsRepo,
      roleRepo,
      tableRepo,
      dataSource as unknown as DataSource,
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
});
