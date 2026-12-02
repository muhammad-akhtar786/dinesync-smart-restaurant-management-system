import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Repository } from 'typeorm';
import { AdminJwtStrategy } from './jwt.strategy';
import { Users, UserStatus } from '../../users/entities/user.schema';

describe('AdminJwtStrategy', () => {
  let strategy: AdminJwtStrategy;
  let userRepo: jest.Mocked<Pick<Repository<Users>, 'findOne'>>;

  beforeEach(() => {
    userRepo = {
      findOne: jest.fn(),
    };
    const configService = {
      get: jest.fn().mockReturnValue('test-jwt-secret'),
    } as unknown as ConfigService;

    strategy = new AdminJwtStrategy(
      userRepo as unknown as Repository<Users>,
      configService,
    );
  });

  it('should reject when user does not exist', async () => {
    userRepo.findOne.mockResolvedValue(null);

    await expect(
      strategy.validate({ sub: 'user-1', email: 'a@test.com' }),
    ).rejects.toThrow(new UnauthorizedException('User no longer exists'));
  });

  it('should reject suspended users', async () => {
    userRepo.findOne.mockResolvedValue({
      id: 'user-1',
      email: 'a@test.com',
      status: UserStatus.SUSPENDED,
      isEmailVerified: true,
      role: { code: 'ADMIN' },
    } as Users);

    await expect(
      strategy.validate({ sub: 'user-1', email: 'a@test.com' }),
    ).rejects.toThrow(
      new UnauthorizedException(
        'Your account has been suspended. Please contact admin.',
      ),
    );
  });

  it('should reject deleted users', async () => {
    userRepo.findOne.mockResolvedValue({
      id: 'user-1',
      email: 'a@test.com',
      status: UserStatus.DELETED,
      isEmailVerified: true,
      role: { code: 'ADMIN' },
    } as Users);

    await expect(
      strategy.validate({ sub: 'user-1', email: 'a@test.com' }),
    ).rejects.toThrow(new UnauthorizedException('Your account has been deleted.'));
  });

  it('should reject unverified users', async () => {
    userRepo.findOne.mockResolvedValue({
      id: 'user-1',
      email: 'a@test.com',
      status: UserStatus.ACTIVE,
      isEmailVerified: false,
      role: { code: 'ADMIN' },
    } as Users);

    await expect(
      strategy.validate({ sub: 'user-1', email: 'a@test.com' }),
    ).rejects.toThrow(
      new UnauthorizedException(
        'Please verify your email before accessing this resource.',
      ),
    );
  });

  it('should reject users without an assigned role', async () => {
    userRepo.findOne.mockResolvedValue({
      id: 'user-1',
      email: 'a@test.com',
      status: UserStatus.ACTIVE,
      isEmailVerified: true,
      role: null,
    } as unknown as Users);

    await expect(
      strategy.validate({ sub: 'user-1', email: 'a@test.com' }),
    ).rejects.toThrow(new UnauthorizedException('User role is not assigned'));
  });

  it('should return authenticated user context with permissions reloaded from DB', async () => {
    userRepo.findOne.mockResolvedValue({
      id: 'user-1',
      email: 'super@test.com',
      status: UserStatus.ACTIVE,
      isEmailVerified: true,
      restaurantId: 'system',
      role: {
        code: 'SUPER_ADMIN',
        rolePermissions: [
          { permission: { code: 'admin:create' } },
          { permission: { code: 'admin:read' } },
        ],
      },
    } as unknown as Users);

    const result = await strategy.validate({
      sub: 'user-1',
      email: 'super@test.com',
      permissions: ['admin:create', 'revoked:permission'],
    });

    expect(userRepo.findOne).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      relations: [
        'role',
        'role.rolePermissions',
        'role.rolePermissions.permission',
      ],
    });
    expect(result).toEqual({
      sub: 'user-1',
      userId: 'user-1',
      email: 'super@test.com',
      role: 'SUPER_ADMIN',
      permissions: ['admin:create', 'admin:read'],
      restaurantId: 'system',
    });
  });

  it('should drop revoked permissions even if still present in JWT payload', async () => {
    userRepo.findOne.mockResolvedValue({
      id: 'user-2',
      email: 'waiter@test.com',
      status: UserStatus.ACTIVE,
      isEmailVerified: true,
      restaurantId: 'rest-1',
      role: {
        code: 'WAITER',
        rolePermissions: [],
      },
    } as unknown as Users);

    const result = await strategy.validate({
      sub: 'user-2',
      email: 'waiter@test.com',
      permissions: ['order:read', 'order:update_status'],
    });

    expect(result.permissions).toEqual([]);
  });
});
