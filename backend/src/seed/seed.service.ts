import { Injectable, OnApplicationBootstrap } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Role } from '../users/entities/role.schema';
import { Permission } from '../users/entities/permission.schema';
import { RolePermission } from '../users/entities/role-permission.schema';
import { Users, UserStatus } from '../users/entities/user.schema';
import { UserCredentials } from '../users/entities/user-credentials.schema';
import { Table } from '../table/entities/table.entity';
import { Order, OrderStatus } from '../order/entities/order.entity';
import { QrService } from '../table/qr.service';

@Injectable()
export class SeedService implements OnApplicationBootstrap {
  constructor(
    @InjectRepository(Role)
    private roleRepository: Repository<Role>,
    @InjectRepository(Permission)
    private permissionRepository: Repository<Permission>,
    @InjectRepository(RolePermission)
    private rolePermissionRepository: Repository<RolePermission>,
    @InjectRepository(Users)
    private userRepository: Repository<Users>,
    @InjectRepository(UserCredentials)
    private credentialsRepository: Repository<UserCredentials>,
    @InjectRepository(Table)
    private tableRepository: Repository<Table>,
    @InjectRepository(Order)
    private orderRepository: Repository<Order>,
    private readonly qrService: QrService,
  ) {}

  async onApplicationBootstrap() {
    if (process.env.NODE_ENV === 'production') {
      return;
    }

    await this.seedAuthorizationData();
  }

  private async seedAuthorizationData() {
    await this.seedRoles();
    await this.seedPermissions();
    await this.seedRolePermissions();
  }

  async seedAll() {
    console.log('🌱 Starting database seed...');

    await this.seedAuthorizationData();
    await this.seedSuperAdmin();
    await this.seedDemoAdmin();
    await this.seedTablesAndOrders();

    console.log('✅ Database seed completed!');
  }

  private async seedRoles() {
    const roles = [
      {
        code: 'SUPER_ADMIN',
        name: 'Super Administrator',
        description: 'Manage all admin accounts across restaurants',
        is_system: true,
      },
      {
        code: 'ADMIN',
        name: 'Restaurant Admin',
        description: 'Full system access',
        is_system: true,
      },
      {
        code: 'MANAGER',
        name: 'Restaurant Manager',
        description: 'Manage daily restaurant operations, staff, and reports',
        is_system: true,
      },
      {
        code: 'WAITER',
        name: 'Waiter Staff',
        description: 'Manage orders and tables',
        is_system: true,
      },
      {
        code: 'KITCHEN',
        name: 'Kitchen Staff',
        description: 'View and update order status',
        is_system: true,
      },
    ];

    const existingRoles = await this.roleRepository.find();
    const existingCodes = new Set(existingRoles.map((r) => r.code));
    const missingRoles = roles.filter((r) => !existingCodes.has(r.code));

    if (missingRoles.length === 0) {
      console.log('⏭️  Roles already seeded, skipping...');
      return;
    }

    await this.roleRepository.save(missingRoles);
    console.log(`✓ Seeded ${missingRoles.length} roles`);
  }

  private async seedPermissions() {
    const permissions = [
      // Menu permissions
      {
        code: 'menu:read',
        resource: 'menu',
        action: 'read',
        description: 'View menu items',
      },
      {
        code: 'menu:write',
        resource: 'menu',
        action: 'write',
        description: 'Create/Edit menu items',
      },
      {
        code: 'menu:create',
        resource: 'menu',
        action: 'create',
        description: 'Create menu items',
      },
      {
        code: 'menu:delete',
        resource: 'menu',
        action: 'delete',
        description: 'Delete menu items',
      },

      // Order permissions
      {
        code: 'order:read',
        resource: 'order',
        action: 'read',
        description: 'View orders',
      },
      {
        code: 'order:create',
        resource: 'order',
        action: 'create',
        description: 'Create orders',
      },
      {
        code: 'order:update_status',
        resource: 'order',
        action: 'update',
        description: 'Update order status',
      },
      {
        code: 'order:cancel',
        resource: 'order',
        action: 'cancel',
        description: 'Cancel orders',
      },

      // Table permissions
      {
        code: 'table:read',
        resource: 'table',
        action: 'read',
        description: 'View tables',
      },
      {
        code: 'table:manage',
        resource: 'table',
        action: 'manage',
        description: 'Manage table settings',
      },
      {
        code: 'table:assign',
        resource: 'table',
        action: 'assign',
        description: 'Assign tables',
      },

      // User permissions (Admin only)
      {
        code: 'user:read',
        resource: 'user',
        action: 'read',
        description: 'View users',
      },
      {
        code: 'user:create',
        resource: 'user',
        action: 'create',
        description: 'Create users',
      },
      {
        code: 'user:update',
        resource: 'user',
        action: 'update',
        description: 'Update users',
      },
      {
        code: 'user:delete',
        resource: 'user',
        action: 'delete',
        description: 'Delete users',
      },

      // Report permissions (Admin only)
      {
        code: 'report:view',
        resource: 'report',
        action: 'view',
        description: 'View reports',
      },
      {
        code: 'report:export',
        resource: 'report',
        action: 'export',
        description: 'Export reports',
      },

      // Admin management permissions (Super Admin only)
      {
        code: 'admin:read',
        resource: 'admin',
        action: 'read',
        description: 'View admin accounts',
      },
      {
        code: 'admin:create',
        resource: 'admin',
        action: 'create',
        description: 'Create admin accounts',
      },
      {
        code: 'admin:update',
        resource: 'admin',
        action: 'update',
        description: 'Update admin accounts',
      },
      {
        code: 'admin:delete',
        resource: 'admin',
        action: 'delete',
        description: 'Deactivate admin accounts',
      },
    ];

    const existingPermissions = await this.permissionRepository.find();
    const existingCodes = new Set(existingPermissions.map((p) => p.code));
    const missingPermissions = permissions.filter(
      (p) => !existingCodes.has(p.code),
    );

    if (missingPermissions.length === 0) {
      console.log('⏭️  Permissions already seeded, skipping...');
      return;
    }

    await this.permissionRepository.save(missingPermissions);
    console.log(`✓ Seeded ${missingPermissions.length} permissions`);
  }

  private async seedRolePermissions() {
    const existingMappings = await this.rolePermissionRepository.find();
    const existingKeys = new Set(
      existingMappings.map((m) => `${m.role_id}:${m.permission_id}`),
    );

    const superAdminRole = await this.roleRepository.findOne({
      where: { code: 'SUPER_ADMIN' },
    });
    const adminRole = await this.roleRepository.findOne({
      where: { code: 'ADMIN' },
    });
    const managerRole = await this.roleRepository.findOne({
      where: { code: 'MANAGER' },
    });
    const waiterRole = await this.roleRepository.findOne({
      where: { code: 'WAITER' },
    });
    const kitchenRole = await this.roleRepository.findOne({
      where: { code: 'KITCHEN' },
    });

    // SUPER_ADMIN gets only admin management permissions
    const superAdminPermissionCodes = [
      'admin:read',
      'admin:create',
      'admin:update',
      'admin:delete',
    ];
    const superAdminPermissions = await this.permissionRepository
      .createQueryBuilder('permission')
      .where('permission.code IN (:...codes)', {
        codes: superAdminPermissionCodes,
      })
      .getMany();
    const superAdminMappings = superAdminRole
      ? superAdminPermissions.map((permission) => ({
          role_id: superAdminRole.id,
          permission_id: permission.id,
        }))
      : [];

    // ADMIN gets all permissions except admin management
    const allPermissions = await this.permissionRepository.find();
    const adminMappings = adminRole
      ? allPermissions
          .filter(
            (permission) =>
              !superAdminPermissionCodes.includes(permission.code),
          )
          .map((permission) => ({
            role_id: adminRole.id,
            permission_id: permission.id,
          }))
      : [];

    // MANAGER gets operational, menu, table, order, and report permissions
    const managerPermissionCodes = [
      'menu:read',
      'menu:write',
      'menu:create',
      'order:read',
      'order:create',
      'order:update_status',
      'order:cancel',
      'table:read',
      'table:write',
      'table:assign',
      'report:view',
    ];
    const managerPermissions = await this.permissionRepository
      .createQueryBuilder('permission')
      .where('permission.code IN (:...codes)', {
        codes: managerPermissionCodes,
      })
      .getMany();
    const managerMappings = managerRole
      ? managerPermissions.map((permission) => ({
          role_id: managerRole.id,
          permission_id: permission.id,
        }))
      : [];

    // WAITER gets specific permissions
    const waiterPermissionCodes = [
      'menu:read',
      'order:read',
      'order:create',
      'order:update_status',
      'table:read',
      'table:assign',
    ];
    const waiterPermissions = await this.permissionRepository
      .createQueryBuilder('permission')
      .where('permission.code IN (:...codes)', { codes: waiterPermissionCodes })
      .getMany();
    const waiterMappings = waiterRole
      ? waiterPermissions.map((permission) => ({
          role_id: waiterRole.id,
          permission_id: permission.id,
        }))
      : [];

    // KITCHEN gets specific permissions
    const kitchenPermissionCodes = ['order:read', 'order:update_status'];
    const kitchenPermissions = await this.permissionRepository
      .createQueryBuilder('permission')
      .where('permission.code IN (:...codes)', {
        codes: kitchenPermissionCodes,
      })
      .getMany();
    const kitchenMappings = kitchenRole
      ? kitchenPermissions.map((permission) => ({
          role_id: kitchenRole.id,
          permission_id: permission.id,
        }))
      : [];

    const candidateMappings = [
      ...superAdminMappings,
      ...adminMappings,
      ...managerMappings,
      ...waiterMappings,
      ...kitchenMappings,
    ];
    const newMappings = candidateMappings.filter(
      (m) => !existingKeys.has(`${m.role_id}:${m.permission_id}`),
    );

    if (newMappings.length === 0) {
      console.log('⏭️  Role permissions already seeded, skipping...');
      return;
    }

    await this.rolePermissionRepository.save(newMappings);

    console.log(
      `✓ Seeded ${newMappings.length} role permissions (SUPER_ADMIN: ${superAdminMappings.length}, ADMIN: ${adminMappings.length}, MANAGER: ${managerMappings.length}, WAITER: ${waiterMappings.length}, KITCHEN: ${kitchenMappings.length})`,
    );
  }

  private async seedSuperAdmin() {
    const superAdminEmail = 'superadmin@smartrestaurant.com';

    // Check if super admin already exists
    const existingSuperAdmin = await this.userRepository.findOne({
      where: { email: superAdminEmail },
    });

    if (existingSuperAdmin) {
      console.log('⏭️  Super Admin already exists, skipping...');
      return;
    }

    // Get SUPER_ADMIN role
    const superAdminRole = await this.roleRepository.findOne({
      where: { code: 'SUPER_ADMIN' },
    });

    if (!superAdminRole) {
      console.log('❌ SUPER_ADMIN role not found, skipping super admin seed');
      return;
    }

    // Create Super Admin user
    const superAdmin = this.userRepository.create({
      email: superAdminEmail,
      full_name: 'Super Administrator',
      role_id: superAdminRole.id,
      status: UserStatus.ACTIVE,
      isEmailVerified: true,
      emailVerifiedAt: new Date(),
      restaurantId: null,
    });

    await this.userRepository.save(superAdmin);

    // Create credentials (password: SuperAdmin@123)
    const passwordHash = await UserCredentials.hashPassword('SuperAdmin@123');
    const credentials = this.credentialsRepository.create({
      user_id: superAdmin.id,
      password_hash: passwordHash,
      password_updated_at: new Date(),
    });

    await this.credentialsRepository.save(credentials);

    console.log('✓ Seeded Super Admin user:');
    console.log('  📧 Email: superadmin@smartrestaurant.com');
    console.log('  🔑 Password: SuperAdmin@123');
  }

  private async seedDemoAdmin() {
    const adminEmail = 'admin@smartrestaurant.com';

    const existingAdmin = await this.userRepository.findOne({
      where: { email: adminEmail },
    });

    if (existingAdmin) {
      console.log('⏭️  Demo Admin already exists, skipping...');
      return;
    }

    const adminRole = await this.roleRepository.findOne({
      where: { code: 'ADMIN' },
    });

    if (!adminRole) {
      console.log('❌ ADMIN role not found, skipping demo admin seed');
      return;
    }

    const demoRestaurantId = '00000000-0000-4000-8000-000000000001';
    const demoAdmin = this.userRepository.create({
      email: adminEmail,
      full_name: 'Demo Restaurant Admin',
      role_id: adminRole.id,
      status: UserStatus.ACTIVE,
      isEmailVerified: true,
      emailVerifiedAt: new Date(),
      restaurantId: demoRestaurantId,
    });

    await this.userRepository.save(demoAdmin);

    const passwordHash = await UserCredentials.hashPassword('Admin@123');
    const credentials = this.credentialsRepository.create({
      user_id: demoAdmin.id,
      password_hash: passwordHash,
      password_updated_at: new Date(),
    });

    await this.credentialsRepository.save(credentials);

    console.log('✓ Seeded Demo Admin user:');
    console.log('  📧 Email: admin@smartrestaurant.com');
    console.log('  🔑 Password: Admin@123');
  }

  private async seedTablesAndOrders() {
    // Prefer existing legacy demo user if present, otherwise use seeded demo admin
    const user =
      (await this.userRepository.findOne({
        where: { email: 'huynhthaitoan254@gmail.com' },
        relations: ['role'],
      })) ??
      (await this.userRepository.findOne({
        where: { email: 'admin@smartrestaurant.com' },
        relations: ['role'],
      }));

    if (!user) {
      console.log(
        '⏭️  No demo admin user found, skipping tables and orders seed',
      );
      return;
    }

    const restaurantId = user.restaurantId || user.id;

    // Check if tables already exist for this restaurant
    const existingTables = await this.tableRepository.count({
      where: { restaurantId },
    });

    if (existingTables > 0) {
      console.log('⏭️  Tables already exist for this restaurant, skipping...');
      return;
    }

    // Create tables
    const tables: Table[] = [];
    for (let i = 1; i <= 10; i++) {
      const table = this.tableRepository.create({
        restaurantId,
        tableNumber: `T${i}`,
        capacity: i <= 4 ? 2 : i <= 8 ? 4 : 6,
        status: 'active',
        occupancyStatus: 'available',
      });
      tables.push(table);
    }

    const savedTables = await this.tableRepository.save(tables);
    for (const table of savedTables) {
      table.qrToken = this.qrService.generateToken(table.id, restaurantId);
      table.qrTokenCreatedAt = new Date();
    }
    await this.tableRepository.save(savedTables);
    console.log(`✓ Seeded 10 tables for user ${user.email}`);

    // Create sample orders
    const orders = [];
    const now = new Date();

    // Order 1: Recent pending order (2 minutes ago)
    const order1 = this.orderRepository.create({
      orderId: `order-${Date.now()}-1`,
      restaurantId,
      table_id: savedTables[0].id,
      tableNumber: savedTables[0].tableNumber,
      guestName: 'Nguyễn Văn A',
      items: [
        {
          id: '1',
          menuItemId: 'menu-item-1',
          menuItemName: 'Phở Bò',
          quantity: 2,
          unitPrice: 50000,
          totalPrice: 100000,
        },
        {
          id: '2',
          menuItemId: 'menu-item-2',
          menuItemName: 'Cà Phê Sữa',
          quantity: 1,
          unitPrice: 25000,
          totalPrice: 25000,
        },
      ],
      subtotal: 125000,
      tax: 12500,
      total: 137500,
      status: OrderStatus.PENDING_ACCEPTANCE,
      createdAt: new Date(now.getTime() - 2 * 60 * 1000), // 2 minutes ago
    });
    orders.push(order1);

    // Order 2: Pending order (4 minutes ago)
    const order2 = this.orderRepository.create({
      orderId: `order-${Date.now()}-2`,
      restaurantId,
      table_id: savedTables[1].id,
      tableNumber: savedTables[1].tableNumber,
      guestName: 'Trần Thị B',
      items: [
        {
          id: '1',
          menuItemId: 'menu-item-3',
          menuItemName: 'Bún Chả',
          quantity: 1,
          unitPrice: 60000,
          totalPrice: 60000,
        },
      ],
      subtotal: 60000,
      tax: 6000,
      total: 66000,
      status: OrderStatus.PENDING_ACCEPTANCE,
      createdAt: new Date(now.getTime() - 4 * 60 * 1000), // 4 minutes ago
    });
    orders.push(order2);

    // Order 4: Accepted order
    const order4 = this.orderRepository.create({
      orderId: `order-${Date.now()}-4`,
      restaurantId,
      table_id: savedTables[3].id,
      tableNumber: savedTables[3].tableNumber,
      guestName: 'Phạm Thị D',
      items: [
        {
          id: '1',
          menuItemId: 'menu-item-5',
          menuItemName: 'Bánh Mì',
          quantity: 2,
          unitPrice: 20000,
          totalPrice: 40000,
        },
      ],
      subtotal: 40000,
      tax: 4000,
      total: 44000,
      status: OrderStatus.ACCEPTED,
      acceptedAt: new Date(now.getTime() - 1 * 60 * 1000),
      createdAt: new Date(now.getTime() - 15 * 60 * 1000), // 15 minutes ago
    });
    orders.push(order4);

    // Order 5: Completed order
    const order5 = this.orderRepository.create({
      orderId: `order-${Date.now()}-5`,
      restaurantId,
      table_id: savedTables[4].id,
      tableNumber: savedTables[4].tableNumber,
      guestName: 'Hoàng Văn E',
      items: [
        {
          id: '1',
          menuItemId: 'menu-item-6',
          menuItemName: 'Gỏi Cuốn',
          quantity: 4,
          unitPrice: 30000,
          totalPrice: 120000,
        },
      ],
      subtotal: 120000,
      tax: 12000,
      total: 132000,
      status: OrderStatus.COMPLETED,
      isPaid: true,
      paidAt: new Date(now.getTime() - 30 * 60 * 1000).toISOString(),
      acceptedAt: new Date(now.getTime() - 59 * 60 * 1000),
      createdAt: new Date(now.getTime() - 60 * 60 * 1000), // 1 hour ago
      updatedAt: new Date(now.getTime() - 30 * 60 * 1000),
    });
    orders.push(order5);

    await this.orderRepository.save(orders);
    console.log(`✓ Seeded 5 sample orders for user ${user.email}`);
  }
}

