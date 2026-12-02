import { Repository } from 'typeorm';
import { SeedService } from './seed.service';
import { Role } from '../users/entities/role.schema';
import { Permission } from '../users/entities/permission.schema';
import { RolePermission } from '../users/entities/role-permission.schema';
import { Users } from '../users/entities/user.schema';
import { UserCredentials } from '../users/entities/user-credentials.schema';
import { Table } from '../table/entities/table.entity';
import { Order } from '../order/entities/order.entity';
import { QrService } from '../table/qr.service';

describe('SeedService', () => {
  let service: SeedService;
  let roleRepo: any;
  let permissionRepo: any;
  let rolePermissionRepo: any;
  let userRepo: any;
  let credentialsRepo: any;
  let tableRepo: any;
  let orderRepo: any;
  let qrService: any;

  beforeEach(() => {
    roleRepo = {
      find: jest.fn().mockResolvedValue([]),
      findOne: jest.fn().mockImplementation(({ where }) =>
        Promise.resolve({ id: `role-${where.code}`, code: where.code }),
      ),
      save: jest.fn().mockResolvedValue([]),
    };

    const qb = {
      where: jest.fn().mockReturnThis(),
      getMany: jest
        .fn()
        .mockResolvedValue([{ id: 'perm-1', code: 'order:read' }]),
    };

    permissionRepo = {
      find: jest
        .fn()
        .mockResolvedValue([{ id: 'perm-1', code: 'order:read' }]),
      save: jest.fn().mockResolvedValue([]),
      createQueryBuilder: jest.fn().mockReturnValue(qb),
    };

    rolePermissionRepo = {
      find: jest.fn().mockResolvedValue([]),
      save: jest.fn().mockResolvedValue([]),
    };

    userRepo = {
      findOne: jest.fn().mockResolvedValue(null),
      create: jest.fn((data) => ({ id: 'user-1', ...data })),
      save: jest.fn((user) => Promise.resolve(user)),
    };

    credentialsRepo = {
      create: jest.fn((data) => data),
      save: jest.fn().mockResolvedValue({}),
    };

    tableRepo = {
      count: jest.fn().mockResolvedValue(0),
      create: jest.fn((data) => ({ id: `table-${data.tableNumber}`, ...data })),
      save: jest.fn((tables) => Promise.resolve(tables)),
    };

    orderRepo = {
      create: jest.fn((data) => data),
      save: jest.fn((orders) => Promise.resolve(orders)),
    };

    qrService = {
      generateToken: jest.fn().mockReturnValue('mock-qr-token'),
    };

    service = new SeedService(
      roleRepo as Repository<Role>,
      permissionRepo as Repository<Permission>,
      rolePermissionRepo as Repository<RolePermission>,
      userRepo as Repository<Users>,
      credentialsRepo as Repository<UserCredentials>,
      tableRepo as Repository<Table>,
      orderRepo as Repository<Order>,
      qrService as QrService,
    );
  });

  it('seeds roles, permissions, role mappings, super admin, demo admin, tables, and orders on a fresh database', async () => {
    userRepo.findOne
      .mockResolvedValueOnce(null) // superAdmin check
      .mockResolvedValueOnce(null) // demoAdmin check
      .mockResolvedValueOnce(null) // legacy user check
      .mockResolvedValueOnce({
        id: 'admin-1',
        email: 'admin@smartrestaurant.com',
        restaurantId: '00000000-0000-4000-8000-000000000001',
      });

    await service.seedAll();

    expect(roleRepo.save).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ code: 'SUPER_ADMIN' }),
        expect.objectContaining({ code: 'ADMIN' }),
        expect.objectContaining({ code: 'MANAGER' }),
        expect.objectContaining({ code: 'WAITER' }),
        expect.objectContaining({ code: 'KITCHEN' }),
      ]),
    );
    expect(permissionRepo.save).toHaveBeenCalled();
    expect(rolePermissionRepo.save).toHaveBeenCalled();
    expect(userRepo.save).toHaveBeenCalledTimes(2);
    expect(tableRepo.save).toHaveBeenCalled();
    expect(orderRepo.save).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          restaurantId: '00000000-0000-4000-8000-000000000001',
        }),
      ]),
    );
  });
});
