import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { Users, UserStatus } from './entities/user.schema';
import { Role } from './entities/role.schema';
import { UserCredentials } from './entities/user-credentials.schema';
import { Table } from '../table/entities/table.entity';
import { Customer } from '../customer-auth/entities/customer.schema';
import { Order } from '../order/entities/order.entity';
import { CreateWaiterDto } from './dto/create-waiter.dto';
import { UpdateWaiterDto } from './dto/update-waiter.dto';
import { CreateKitchenStaffDto } from './dto/create-kitchen-staff.dto';
import { UpdateKitchenStaffDto } from './dto/update-kitchen-staff.dto';

type StaffRoleInfo = {
  code: string;
  name: string;
};

type StaffDetails = {
  id: string;
  email: string;
  full_name: string;
  avatar_url: string;
  status: UserStatus;
  created_at: Date;
  updated_at: Date;
  role: StaffRoleInfo;
  assignedTablesCount?: number;
};

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(Users)
    private readonly usersRepository: Repository<Users>,
    @InjectRepository(UserCredentials)
    private readonly credentialsRepo: Repository<UserCredentials>,
    @InjectRepository(Role)
    private readonly roleRepo: Repository<Role>,
    @InjectRepository(Table)
    private readonly tableRepo: Repository<Table>,
    private dataSource: DataSource,
    @Optional()
    @InjectRepository(Customer)
    private readonly customerRepo?: Repository<Customer>,
    @Optional()
    @InjectRepository(Order)
    private readonly orderRepo?: Repository<Order>,
  ) {}

  private assertRestaurantContext(restaurantId?: string): string {
    if (!restaurantId) {
      throw new BadRequestException('Restaurant context is required');
    }
    return restaurantId;
  }

  async getWaiters(restaurantId: string) {
    const scopedRestaurantId = this.assertRestaurantContext(restaurantId);
    // Get all waiters with their assigned tables count
    const waiters = await this.usersRepository
      .createQueryBuilder('user')
      .leftJoin('user.role', 'role')
      .leftJoin(
        Table,
        'table',
        'table.waiter_id = user.id AND table.restaurantId = :restaurantId',
        { restaurantId: scopedRestaurantId },
      )
      .where('role.code = :roleCode', { roleCode: 'WAITER' })
      .andWhere('user.restaurantId = :restaurantId', {
        restaurantId: scopedRestaurantId,
      })
      .andWhere('user.status IN (:...statuses)', {
        statuses: [UserStatus.ACTIVE, UserStatus.SUSPENDED],
      })
      .select([
        'user.id',
        'user.email',
        'user.full_name',
        'user.avatar_url',
        'user.status',
        'user.created_at',
        'user.updated_at',
      ])
      .addSelect('COUNT(table.id)', 'assignedTablesCount')
      .addSelect('role.code', 'role_code')
      .addSelect('role.name', 'role_name')
      .groupBy('user.id')
      .addGroupBy('role.id')
      .addGroupBy('role.code')
      .addGroupBy('role.name')
      .orderBy('user.full_name', 'ASC')
      .getRawAndEntities();

    // Map results to include assignedTablesCount
    return waiters.entities.map((waiter, index) => ({
      id: waiter.id,
      email: waiter.email,
      full_name: waiter.full_name,
      avatar_url: waiter.avatar_url,
      status: waiter.status,
      created_at: waiter.created_at,
      updated_at: waiter.updated_at,
      role: {
        code: waiters.raw[index].role_code,
        name: waiters.raw[index].role_name,
      },
      assignedTablesCount: parseInt(waiters.raw[index].assignedTablesCount) || 0,
    }));
  }

  async getWaiterById(id: string, restaurantId: string): Promise<StaffDetails> {
    const scopedRestaurantId = this.assertRestaurantContext(restaurantId);
    const result = await this.usersRepository
      .createQueryBuilder('user')
      .leftJoin('user.role', 'role')
      .leftJoin(
        Table,
        'table',
        'table.waiter_id = user.id AND table.restaurantId = :restaurantId',
        { restaurantId: scopedRestaurantId },
      )
      .where('user.id = :id', { id })
      .andWhere('user.restaurantId = :restaurantId', {
        restaurantId: scopedRestaurantId,
      })
      .andWhere('role.code = :roleCode', { roleCode: 'WAITER' })
      .select([
        'user.id',
        'user.email',
        'user.full_name',
        'user.avatar_url',
        'user.status',
        'user.created_at',
        'user.updated_at',
      ])
      .addSelect('COUNT(table.id)', 'assignedTablesCount')
      .addSelect('role.code', 'role_code')
      .addSelect('role.name', 'role_name')
      .groupBy('user.id')
      .addGroupBy('role.id')
      .addGroupBy('role.code')
      .addGroupBy('role.name')
      .getRawAndEntities();

    if (!result.entities.length) {
      throw new NotFoundException('Waiter not found');
    }

    const waiter = result.entities[0];
    const raw = result.raw[0];

    return {
      id: waiter.id,
      email: waiter.email,
      full_name: waiter.full_name,
      avatar_url: waiter.avatar_url,
      status: waiter.status,
      created_at: waiter.created_at,
      updated_at: waiter.updated_at,
      role: {
        code: raw.role_code,
        name: raw.role_name,
      },
      assignedTablesCount: parseInt(raw.assignedTablesCount) || 0,
    };
  }

  private async createStaffMember(
    dto: CreateWaiterDto | CreateKitchenStaffDto,
    roleCode: 'WAITER' | 'KITCHEN',
    restaurantId: string,
  ): Promise<Users> {
    const scopedRestaurantId = this.assertRestaurantContext(restaurantId);

    const exists = await this.usersRepository.findOne({
      where: { email: dto.email },
    });
    if (exists) {
      throw new BadRequestException('Email already exists');
    }

    const role = await this.roleRepo.findOne({
      where: { code: roleCode },
    });
    if (!role) {
      throw new BadRequestException(`${roleCode} role not found`);
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const user = this.usersRepository.create({
        email: dto.email,
        full_name: dto.full_name,
        avatar_url: dto.avatar_url,
        role_id: role.id,
        restaurantId: scopedRestaurantId,
        status: UserStatus.ACTIVE,
        isEmailVerified: true, // Staff accounts are pre-verified by admin
      });
      await queryRunner.manager.save(user);

      const passwordHash = await UserCredentials.hashPassword(dto.password);
      const credentials = this.credentialsRepo.create({
        user_id: user.id,
        password_hash: passwordHash,
        password_updated_at: new Date(),
      });
      await queryRunner.manager.save(credentials);

      await queryRunner.commitTransaction();

      return this.usersRepository.findOne({
        where: { id: user.id },
        relations: ['role'],
      });
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  private async findScopedStaffOrThrow(
    id: string,
    roleCode: 'WAITER' | 'KITCHEN',
    restaurantId: string,
    notFoundMessage: string,
  ): Promise<Users> {
    const scopedRestaurantId = this.assertRestaurantContext(restaurantId);
    const staff = await this.usersRepository.findOne({
      where: { id, restaurantId: scopedRestaurantId },
      relations: ['role'],
    });

    if (!staff || staff.role?.code !== roleCode) {
      throw new NotFoundException(notFoundMessage);
    }

    return staff;
  }

  private async updateStaffMember(
    id: string,
    dto: UpdateWaiterDto | UpdateKitchenStaffDto,
    roleCode: 'WAITER' | 'KITCHEN',
    restaurantId: string,
    notFoundMessage: string,
  ): Promise<Users> {
    const staff = await this.findScopedStaffOrThrow(
      id,
      roleCode,
      restaurantId,
      notFoundMessage,
    );

    if (dto.email && dto.email !== staff.email) {
      const emailExists = await this.usersRepository.findOne({
        where: { email: dto.email },
      });
      if (emailExists) {
        throw new BadRequestException('Email already exists');
      }
    }

    if (dto.email) staff.email = dto.email;
    if (dto.full_name) staff.full_name = dto.full_name;
    if (dto.avatar_url !== undefined) staff.avatar_url = dto.avatar_url;

    if (dto.password) {
      const passwordHash = await UserCredentials.hashPassword(dto.password);
      await this.credentialsRepo.update(
        { user_id: id },
        {
          password_hash: passwordHash,
          password_updated_at: new Date(),
        },
      );
    }

    return this.usersRepository.save(staff);
  }

  async createWaiter(dto: CreateWaiterDto, restaurantId: string): Promise<Users> {
    return this.createStaffMember(dto, 'WAITER', restaurantId);
  }

  async updateWaiter(
    id: string,
    dto: UpdateWaiterDto,
    restaurantId: string,
  ): Promise<Users> {
    return this.updateStaffMember(
      id,
      dto,
      'WAITER',
      restaurantId,
      'Waiter not found',
    );
  }

  async deleteWaiter(id: string, restaurantId: string): Promise<void> {
    const scopedRestaurantId = this.assertRestaurantContext(restaurantId);
    await this.findScopedStaffOrThrow(
      id,
      'WAITER',
      scopedRestaurantId,
      'Waiter not found',
    );

    // Soft delete - set status to DELETED
    await this.usersRepository.update(
      { id, restaurantId: scopedRestaurantId },
      { status: UserStatus.DELETED },
    );

    // Unassign from all tables in this restaurant
    await this.tableRepo.update(
      { waiter_id: id, restaurantId: scopedRestaurantId },
      { waiter_id: null },
    );
  }

  async suspendWaiter(id: string, restaurantId: string): Promise<void> {
    const scopedRestaurantId = this.assertRestaurantContext(restaurantId);
    const waiter = await this.findScopedStaffOrThrow(
      id,
      'WAITER',
      scopedRestaurantId,
      'Waiter not found',
    );

    const newStatus =
      waiter.status === UserStatus.SUSPENDED
        ? UserStatus.ACTIVE
        : UserStatus.SUSPENDED;

    await this.usersRepository.update(
      { id, restaurantId: scopedRestaurantId },
      { status: newStatus },
    );
  }

  // ============= KITCHEN STAFF METHODS =============

  async getKitchenStaff(restaurantId: string) {
    const scopedRestaurantId = this.assertRestaurantContext(restaurantId);
    const staff = await this.usersRepository
      .createQueryBuilder('user')
      .leftJoin('user.role', 'role')
      .where('role.code = :roleCode', { roleCode: 'KITCHEN' })
      .andWhere('user.restaurantId = :restaurantId', {
        restaurantId: scopedRestaurantId,
      })
      .andWhere('user.status IN (:...statuses)', {
        statuses: [UserStatus.ACTIVE, UserStatus.SUSPENDED],
      })
      .select([
        'user.id',
        'user.email',
        'user.full_name',
        'user.avatar_url',
        'user.status',
        'user.created_at',
        'user.updated_at',
      ])
      .addSelect('role.code', 'role_code')
      .addSelect('role.name', 'role_name')
      .orderBy('user.full_name', 'ASC')
      .getRawAndEntities();

    return staff.entities.map((member, index) => ({
      id: member.id,
      email: member.email,
      full_name: member.full_name,
      avatar_url: member.avatar_url,
      status: member.status,
      created_at: member.created_at,
      updated_at: member.updated_at,
      role: {
        code: staff.raw[index].role_code,
        name: staff.raw[index].role_name,
      },
    }));
  }

  async getKitchenStaffById(
    id: string,
    restaurantId: string,
  ): Promise<StaffDetails> {
    const scopedRestaurantId = this.assertRestaurantContext(restaurantId);
    const result = await this.usersRepository
      .createQueryBuilder('user')
      .leftJoin('user.role', 'role')
      .where('user.id = :id', { id })
      .andWhere('user.restaurantId = :restaurantId', {
        restaurantId: scopedRestaurantId,
      })
      .andWhere('role.code = :roleCode', { roleCode: 'KITCHEN' })
      .select([
        'user.id',
        'user.email',
        'user.full_name',
        'user.avatar_url',
        'user.status',
        'user.created_at',
        'user.updated_at',
      ])
      .addSelect('role.code', 'role_code')
      .addSelect('role.name', 'role_name')
      .getRawAndEntities();

    if (!result.entities.length) {
      throw new NotFoundException('Kitchen staff not found');
    }

    const staff = result.entities[0];
    const raw = result.raw[0];

    return {
      id: staff.id,
      email: staff.email,
      full_name: staff.full_name,
      avatar_url: staff.avatar_url,
      status: staff.status,
      created_at: staff.created_at,
      updated_at: staff.updated_at,
      role: {
        code: raw.role_code,
        name: raw.role_name,
      },
    };
  }

  async createKitchenStaff(
    dto: CreateKitchenStaffDto,
    restaurantId: string,
  ): Promise<Users> {
    return this.createStaffMember(dto, 'KITCHEN', restaurantId);
  }

  async updateKitchenStaff(
    id: string,
    dto: UpdateKitchenStaffDto,
    restaurantId: string,
  ): Promise<Users> {
    return this.updateStaffMember(
      id,
      dto,
      'KITCHEN',
      restaurantId,
      'Kitchen staff not found',
    );
  }

  async deleteKitchenStaff(id: string, restaurantId: string): Promise<void> {
    const scopedRestaurantId = this.assertRestaurantContext(restaurantId);
    await this.findScopedStaffOrThrow(
      id,
      'KITCHEN',
      scopedRestaurantId,
      'Kitchen staff not found',
    );

    await this.usersRepository.update(
      { id, restaurantId: scopedRestaurantId },
      { status: UserStatus.DELETED },
    );
  }

  async suspendKitchenStaff(id: string, restaurantId: string): Promise<void> {
    const scopedRestaurantId = this.assertRestaurantContext(restaurantId);
    const staff = await this.findScopedStaffOrThrow(
      id,
      'KITCHEN',
      scopedRestaurantId,
      'Kitchen staff not found',
    );

    const newStatus =
      staff.status === UserStatus.SUSPENDED
        ? UserStatus.ACTIVE
        : UserStatus.SUSPENDED;

    await this.usersRepository.update(
      { id, restaurantId: scopedRestaurantId },
      { status: newStatus },
    );
  }

  // ============= CUSTOMER MANAGEMENT METHODS =============

  async getCustomers(
    restaurantId: string,
    filters?: { search?: string; status?: 'ACTIVE' | 'SUSPENDED' },
  ) {
    const scopedRestaurantId = this.assertRestaurantContext(restaurantId);
    if (!this.customerRepo || !this.orderRepo) {
      return [];
    }

    const qb = this.customerRepo
      .createQueryBuilder('customer')
      .innerJoin(
        Order,
        'ord',
        'ord.customer_id = customer.id AND ord.restaurantId = :restaurantId AND ord.isDeleted = false',
        { restaurantId: scopedRestaurantId },
      )
      .select([
        'customer.id AS id',
        'customer.email AS email',
        'customer.firstName AS "firstName"',
        'customer.lastName AS "lastName"',
        'customer.phoneNumber AS "phoneNumber"',
        'customer.isEmailVerified AS "isEmailVerified"',
        'customer.status AS status',
        'customer.createdAt AS "createdAt"',
      ])
      .addSelect('COUNT(ord.id)', 'ordersCount')
      .addSelect('COALESCE(SUM(ord.total), 0)', 'totalSpent')
      .addSelect('MAX(ord.createdAt)', 'lastOrderAt')
      .groupBy('customer.id')
      .orderBy('MAX(ord.createdAt)', 'DESC');

    if (filters?.status) {
      qb.andWhere('customer.status = :status', { status: filters.status });
    }

    if (filters?.search?.trim()) {
      const search = `%${filters.search.trim().toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(customer.email) LIKE :search OR LOWER(COALESCE(customer.firstName, \'\')) LIKE :search OR LOWER(COALESCE(customer.lastName, \'\')) LIKE :search)',
        { search },
      );
    }

    const rows = await qb.getRawMany();
    return rows.map((row) => ({
      id: row.id,
      email: row.email,
      firstName: row.firstName,
      lastName: row.lastName,
      fullName:
        `${row.firstName || ''} ${row.lastName || ''}`.trim() || row.email,
      phoneNumber: row.phoneNumber,
      isEmailVerified: Boolean(row.isEmailVerified),
      status: row.status || 'ACTIVE',
      createdAt: row.createdAt,
      ordersCount: Number(row.ordersCount) || 0,
      totalSpent: Number(row.totalSpent) || 0,
      lastOrderAt: row.lastOrderAt,
    }));
  }

  async getCustomerById(customerId: string, restaurantId: string) {
    const scopedRestaurantId = this.assertRestaurantContext(restaurantId);
    if (!this.customerRepo || !this.orderRepo) {
      throw new NotFoundException('Customer not found');
    }

    const orders = await this.orderRepo.find({
      where: {
        customer_id: customerId,
        restaurantId: scopedRestaurantId,
        isDeleted: false,
      },
      order: { createdAt: 'DESC' },
      take: 25,
    });

    if (orders.length === 0) {
      throw new NotFoundException('Customer not found in this restaurant');
    }

    const customer = await this.customerRepo.findOne({
      where: { id: customerId },
    });

    if (!customer) {
      throw new NotFoundException('Customer not found');
    }

    const totalSpent = orders.reduce(
      (sum, o) => sum + (Number(o.total) || 0),
      0,
    );

    return {
      id: customer.id,
      email: customer.email,
      firstName: customer.firstName,
      lastName: customer.lastName,
      fullName:
        `${customer.firstName || ''} ${customer.lastName || ''}`.trim() ||
        customer.email,
      phoneNumber: customer.phoneNumber,
      isEmailVerified: customer.isEmailVerified,
      status: customer.status || 'ACTIVE',
      createdAt: customer.createdAt,
      ordersCount: orders.length,
      totalSpent,
      recentOrders: orders.map((o) => ({
        id: o.id,
        orderId: o.orderId,
        tableNumber: o.tableNumber,
        status: o.status,
        total: Number(o.total) || 0,
        isPaid: o.isPaid,
        createdAt: o.createdAt,
      })),
    };
  }

  async toggleCustomerStatus(customerId: string, restaurantId: string) {
    const scopedRestaurantId = this.assertRestaurantContext(restaurantId);
    if (!this.customerRepo || !this.orderRepo) {
      throw new NotFoundException('Customer not found');
    }

    const hasRestaurantOrder = await this.orderRepo.findOne({
      where: {
        customer_id: customerId,
        restaurantId: scopedRestaurantId,
        isDeleted: false,
      },
    });

    if (!hasRestaurantOrder) {
      throw new NotFoundException('Customer not found in this restaurant');
    }

    const customer = await this.customerRepo.findOne({
      where: { id: customerId },
    });
    if (!customer) {
      throw new NotFoundException('Customer not found');
    }

    const newStatus =
      customer.status === 'SUSPENDED' ? 'ACTIVE' : 'SUSPENDED';
    await this.customerRepo.update(customerId, { status: newStatus });

    return { id: customerId, status: newStatus };
  }
}

