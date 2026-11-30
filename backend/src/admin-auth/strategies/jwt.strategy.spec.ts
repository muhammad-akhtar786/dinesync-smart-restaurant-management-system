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

  it('should return authenticated user context for active, verified user', async () => {
    userRepo.findOne.mockResolvedValue({
      id: 'user-1',
      email: 'super@test.com',
      status: UserStatus.ACTIVE,
      isEmailVerified: true,
      restaurantId: 'system',
      role: { code: 'SUPER_ADMIN' },
    } as Users);

    const result = await strategy.validate({
      sub: 'user-1',
      email: 'super@test.com',
      permissions: ['admin:create'],
    });

    expect(result).toEqual({
      sub: 'user-1',
      userId: 'user-1',
      email: 'super@test.com',
      role: 'SUPER_ADMIN',
      permissions: ['admin:create'],
      restaurantId: 'system',
    });
  });
});
