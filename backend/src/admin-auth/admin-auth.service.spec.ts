import {
  BadRequestException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import * as crypto from 'crypto';
import { DataSource } from 'typeorm';
import { EmailService } from '../email/email.service';
import { Role } from '../users/entities/role.schema';
import { UserCredentials } from '../users/entities/user-credentials.schema';
import { Users, UserStatus } from '../users/entities/user.schema';
import { AdminAuthService } from './admin-auth.service';
import { SignupDto } from './dto/sign-up.dto';
import { RestaurantSignupDto } from './dto/restaurant-sign-up.dto';
import { AdminAuditLog } from './entities/admin-audit-log.schema';
import { AdminEmailVerificationToken } from './entities/admin-email-verification-token.schema';
import { AdminPasswordResetToken } from './entities/admin-password-reset-token.schema';
import { RefreshToken } from './entities/refresh-token.schema';

describe('AdminAuthService', () => {
  let service: AdminAuthService;

  const mockQueryRunner = {
    connect: jest.fn(),
    startTransaction: jest.fn(),
    commitTransaction: jest.fn(),
    rollbackTransaction: jest.fn(),
    release: jest.fn(),
    manager: {
      save: jest.fn(),
    },
  };

  const mockUserRepo = {
    findOne: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
  };

  const mockCredentialsRepo = {
    create: jest.fn(),
    save: jest.fn(),
  };

  const mockRefreshTokenRepo = {
    findOne: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
    createQueryBuilder: jest.fn(),
  };

  const mockRoleRepo = {
    findOne: jest.fn(),
  };

  const mockVerificationTokenRepo = {
    findOne: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
    upsert: jest.fn(),
    createQueryBuilder: jest.fn(),
  };

  const mockResetTokenRepo = {
    findOne: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
    createQueryBuilder: jest.fn(),
  };

  const mockAuditLogRepo = {
    create: jest.fn(),
    save: jest.fn(),
  };

  const mockJwtService = {
    signAsync: jest.fn(),
  };

  const mockEmailService = {
    sendAdminVerificationEmail: jest.fn(),
    sendAdminPasswordResetEmail: jest.fn(),
  };

  const mockConfigService = {
    get: jest.fn((key: string) => {
      if (key === 'JWT_ACCESS_EXPIRY') return '15m';
      if (key === 'JWT_REFRESH_EXPIRY_DAYS') return '7';
      return undefined;
    }),
  };

  const mockDataSource = {
    createQueryRunner: jest.fn(() => mockQueryRunner),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    mockEmailService.sendAdminVerificationEmail.mockResolvedValue(true);
    mockAuditLogRepo.create.mockImplementation((data: unknown) => data);
    mockAuditLogRepo.save.mockResolvedValue({});

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AdminAuthService,
        { provide: getRepositoryToken(Users), useValue: mockUserRepo },
        {
          provide: getRepositoryToken(UserCredentials),
          useValue: mockCredentialsRepo,
        },
        {
          provide: getRepositoryToken(RefreshToken),
          useValue: mockRefreshTokenRepo,
        },
        { provide: getRepositoryToken(Role), useValue: mockRoleRepo },
        {
          provide: getRepositoryToken(AdminEmailVerificationToken),
          useValue: mockVerificationTokenRepo,
        },
        {
          provide: getRepositoryToken(AdminPasswordResetToken),
          useValue: mockResetTokenRepo,
        },
        {
          provide: getRepositoryToken(AdminAuditLog),
          useValue: mockAuditLogRepo,
        },
        { provide: JwtService, useValue: mockJwtService },
        { provide: DataSource, useValue: mockDataSource },
        { provide: EmailService, useValue: mockEmailService },
        { provide: ConfigService, useValue: mockConfigService },
      ],
    }).compile();

    service = module.get<AdminAuthService>(AdminAuthService);
  });

  describe('signup', () => {
    const validDto: SignupDto = {
      email: 'newadmin@restaurant.com',
      password: 'Password123!',
      fullName: 'New Restaurant Admin',
    };

    it('should always assign ADMIN role, require email verification, and not issue tokens', async () => {
      mockUserRepo.findOne.mockResolvedValue(null);
      mockRoleRepo.findOne.mockResolvedValue({
        id: 'role-admin-id',
        code: 'ADMIN',
        rolePermissions: [],
      });
      mockUserRepo.create.mockImplementation((data: Record<string, unknown>) => ({
        id: 'user-admin-1',
        ...data,
      }));
      mockCredentialsRepo.create.mockImplementation(
        (data: Record<string, unknown>) => data,
      );
      mockVerificationTokenRepo.create.mockImplementation(
        (data: Record<string, unknown>) => data,
      );
      mockQueryRunner.manager.save.mockResolvedValue({});
      jest
        .spyOn(UserCredentials, 'hashPassword')
        .mockResolvedValue('hashed-password');

      const result = await service.signup(validDto);

      expect(mockRoleRepo.findOne).toHaveBeenCalledWith({
        where: { code: 'ADMIN' },
      });
      expect(mockUserRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          email: validDto.email,
          full_name: validDto.fullName,
          role_id: 'role-admin-id',
          status: UserStatus.ACTIVE,
          isEmailVerified: false,
        }),
      );
      expect(mockUserRepo.create.mock.calls[0][0].restaurantId).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
      );
      expect(mockQueryRunner.commitTransaction).toHaveBeenCalledTimes(1);
      expect(mockEmailService.sendAdminVerificationEmail).toHaveBeenCalledWith(
        validDto.email,
        validDto.fullName,
        expect.any(String),
      );
      expect(mockJwtService.signAsync).not.toHaveBeenCalled();
      expect(mockRefreshTokenRepo.save).not.toHaveBeenCalled();
      expect(result).not.toHaveProperty('access_token');
      expect(result).not.toHaveProperty('refresh_token');
      expect(result).toEqual({
        message:
          'Account created successfully. Please check your email to verify your account.',
        requiresEmailVerification: true,
        user: expect.objectContaining({
          id: 'user-admin-1',
          email: validDto.email,
          fullName: validDto.fullName,
          role: 'ADMIN',
          isEmailVerified: false,
        }) as unknown,
      });
    });

    it('maps public restaurant registration to a fixed ADMIN signup', async () => {
      const restaurantDto: RestaurantSignupDto = {
        email: 'newrestaurant@example.com',
        password: 'Password123!',
        restaurantName: 'New Restaurant',
      };
      const signupResult = {
        message: 'Account created successfully.',
        requiresEmailVerification: true,
        user: {
          id: 'user-admin-1',
          email: restaurantDto.email,
          fullName: restaurantDto.restaurantName,
          role: 'ADMIN',
          restaurantId: 'restaurant-uuid',
          isEmailVerified: false,
        },
      };
      const signupSpy = jest
        .spyOn(service, 'signup')
        .mockResolvedValue(signupResult);

      await expect(service.registerRestaurant(restaurantDto)).resolves.toBe(
        signupResult,
      );
      expect(signupSpy).toHaveBeenCalledWith({
        email: restaurantDto.email,
        password: restaurantDto.password,
        fullName: restaurantDto.restaurantName,
      });
    });

    it.each(['SUPER_ADMIN', 'ADMIN', 'WAITER', 'KITCHEN', 'ANY_ROLE'])(
      'should reject injected roleCode (%s) in signup payload',
      async (injectedRoleCode) => {
        const maliciousDto = {
          ...validDto,
          roleCode: injectedRoleCode,
        } as unknown as SignupDto;

        await expect(service.signup(maliciousDto)).rejects.toThrow(
          new ForbiddenException('Role assignment during signup is not permitted'),
        );
        expect(mockUserRepo.findOne).not.toHaveBeenCalled();
        expect(mockRoleRepo.findOne).not.toHaveBeenCalled();
      },
    );

    it('should reject injected role property in signup payload', async () => {
      const maliciousDto = {
        ...validDto,
        role: 'SUPER_ADMIN',
      } as unknown as SignupDto;

      await expect(service.signup(maliciousDto)).rejects.toThrow(
        new ForbiddenException('Role assignment during signup is not permitted'),
      );
      expect(mockRoleRepo.findOne).not.toHaveBeenCalled();
    });

    it('should throw BadRequestException if email already exists', async () => {
      mockUserRepo.findOne.mockResolvedValue({ id: 'existing-id' });

      await expect(service.signup(validDto)).rejects.toThrow(
        new BadRequestException('Email already exists'),
      );
    });

    it('should throw BadRequestException if ADMIN role is missing', async () => {
      mockUserRepo.findOne.mockResolvedValue(null);
      mockRoleRepo.findOne.mockResolvedValue(null);

      await expect(service.signup(validDto)).rejects.toThrow(
        new BadRequestException('Invalid role'),
      );
    });
  });

  describe('login and email verification enforcement', () => {
    const createMockUser = (overrides: Partial<Users> = {}) =>
      ({
        id: 'user-1',
        email: 'admin@restaurant.com',
        full_name: 'Admin User',
        status: UserStatus.ACTIVE,
        isEmailVerified: true,
        restaurantId: 'rest_1',
        role: {
          id: 'role-admin',
          code: 'ADMIN',
          rolePermissions: [{ permission: { code: 'menu:read' } }],
        },
        credentials: {
          isLocked: jest.fn().mockReturnValue(false),
          validatePassword: jest.fn().mockResolvedValue(true),
          incrementFailedAttempts: jest.fn(),
          resetFailedAttempts: jest.fn(),
        },
        ...overrides,
      }) as unknown as Users;

    it('should reject login when email is not verified', async () => {
      const unverifiedUser = createMockUser({ isEmailVerified: false });
      mockUserRepo.findOne.mockResolvedValue(unverifiedUser);

      await expect(
        service.login({
          email: 'admin@restaurant.com',
          password: 'Password123!',
        }),
      ).rejects.toThrow(
        new UnauthorizedException(
          'Please verify your email before logging in. Check your inbox or request a new verification link.',
        ),
      );
      expect(mockJwtService.signAsync).not.toHaveBeenCalled();
    });

    it.each([UserStatus.SUSPENDED, UserStatus.DELETED])(
      'should reject login for inactive user status (%s)',
      async (status) => {
        const inactiveUser = createMockUser({ status });
        mockUserRepo.findOne.mockResolvedValue(inactiveUser);

        await expect(
          service.login({
            email: 'admin@restaurant.com',
            password: 'Password123!',
          }),
        ).rejects.toThrow(new UnauthorizedException('Account is not active'));
        expect(mockJwtService.signAsync).not.toHaveBeenCalled();
      },
    );

    it('should allow login after email verification completes', async () => {
      const user = createMockUser({ isEmailVerified: false });
      const verificationToken = {
        id: 'ver-1',
        userId: user.id,
        email: user.email,
        token: 'valid-verify-token',
        expiresAt: new Date(Date.now() + 60_000),
        isUsed: false,
      };

      mockVerificationTokenRepo.findOne.mockResolvedValue(verificationToken);
      mockUserRepo.findOne.mockResolvedValue(user);
      mockUserRepo.save.mockImplementation((saved: Users) =>
        Promise.resolve(saved),
      );
      mockVerificationTokenRepo.save.mockResolvedValue({
        ...verificationToken,
        isUsed: true,
      });

      const verifyRes = await service.verifyEmail('valid-verify-token');
      expect(verifyRes).toEqual({ message: 'Email verified successfully' });
      expect(user.isEmailVerified).toBe(true);

      mockJwtService.signAsync.mockResolvedValue('signed-access-jwt');
      mockRefreshTokenRepo.create.mockImplementation(
        (data: Record<string, unknown>) => data,
      );
      mockRefreshTokenRepo.save.mockResolvedValue({});

      const loginRes = await service.login({
        email: 'admin@restaurant.com',
        password: 'Password123!',
      });

      expect(loginRes.access_token).toBe('signed-access-jwt');
      expect(loginRes.refresh_token).toBeDefined();
      expect(loginRes.user.role).toBe('ADMIN');
    });
  });

  describe('refreshAccessToken', () => {
    const rawToken = 'sample-refresh-token';
    const tokenHash = crypto
      .createHash('sha256')
      .update(rawToken)
      .digest('hex');

    it('should reject refresh when user email is unverified', async () => {
      mockRefreshTokenRepo.findOne.mockResolvedValue({
        token_hash: tokenHash,
        isValid: () => true,
        revoke: jest.fn(),
        user: {
          id: 'user-1',
          status: UserStatus.ACTIVE,
          isEmailVerified: false,
          role: { code: 'ADMIN', rolePermissions: [] },
        },
      });

      await expect(service.refreshAccessToken(rawToken)).rejects.toThrow(
        UnauthorizedException,
      );
      expect(mockJwtService.signAsync).not.toHaveBeenCalled();
    });

    it.each([UserStatus.SUSPENDED, UserStatus.DELETED])(
      'should reject refresh when user status is %s',
      async (status) => {
        mockRefreshTokenRepo.findOne.mockResolvedValue({
          token_hash: tokenHash,
          isValid: () => true,
          revoke: jest.fn(),
          user: {
            id: 'user-1',
            status,
            isEmailVerified: true,
            role: { code: 'ADMIN', rolePermissions: [] },
          },
        });

        await expect(service.refreshAccessToken(rawToken)).rejects.toThrow(
          new UnauthorizedException('Account is not active'),
        );
        expect(mockJwtService.signAsync).not.toHaveBeenCalled();
      },
    );
  });

  describe('email verification and resend', () => {
    it('should resend verification by upserting token on email and sending email', async () => {
      const user = {
        id: 'user-1',
        email: 'admin@restaurant.com',
        full_name: 'Admin User',
        isEmailVerified: false,
      };
      mockUserRepo.findOne.mockResolvedValue(user);
      mockVerificationTokenRepo.upsert.mockResolvedValue({});
      mockEmailService.sendAdminVerificationEmail.mockResolvedValue(true);

      const res = await service.resendVerification('admin@restaurant.com');

      expect(res).toEqual({ message: 'Verification email sent' });
      expect(mockVerificationTokenRepo.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'user-1',
          email: 'admin@restaurant.com',
          isUsed: false,
          token: expect.any(String),
          expiresAt: expect.any(Date),
        }),
        ['email'],
      );
      expect(mockEmailService.sendAdminVerificationEmail).toHaveBeenCalledWith(
        'admin@restaurant.com',
        'Admin User',
        expect.any(String),
      );
    });

    it('should handle multiple resend requests without duplicate key errors and generate distinct tokens', async () => {
      const user = {
        id: 'user-1',
        email: 'admin@restaurant.com',
        full_name: 'Admin User',
        isEmailVerified: false,
      };
      mockUserRepo.findOne.mockResolvedValue(user);
      mockVerificationTokenRepo.upsert.mockResolvedValue({});
      mockEmailService.sendAdminVerificationEmail.mockResolvedValue(true);

      await service.resendVerification('admin@restaurant.com');
      await service.resendVerification('admin@restaurant.com');

      expect(mockVerificationTokenRepo.upsert).toHaveBeenCalledTimes(2);
      const firstToken =
        mockVerificationTokenRepo.upsert.mock.calls[0][0].token;
      const secondToken =
        mockVerificationTokenRepo.upsert.mock.calls[1][0].token;
      expect(firstToken).not.toBe(secondToken);
    });

    it('should reject resendVerification for already verified account', async () => {
      mockUserRepo.findOne.mockResolvedValue({
        id: 'user-1',
        email: 'admin@restaurant.com',
        isEmailVerified: true,
      });

      await expect(
        service.resendVerification('admin@restaurant.com'),
      ).rejects.toThrow(new BadRequestException('Email already verified'));
      expect(mockVerificationTokenRepo.upsert).not.toHaveBeenCalled();
    });

    it('should reject expired verification token', async () => {
      const expiredDate = new Date(Date.now() - 60 * 1000);
      mockVerificationTokenRepo.findOne.mockResolvedValue({
        id: 'tok-1',
        userId: 'user-1',
        token: 'expired-token',
        isUsed: false,
        expiresAt: expiredDate,
      });

      await expect(service.verifyEmail('expired-token')).rejects.toThrow(
        new BadRequestException('Verification token expired'),
      );
    });

    it('should reject already used verification token', async () => {
      mockVerificationTokenRepo.findOne.mockResolvedValue({
        id: 'tok-1',
        userId: 'user-1',
        token: 'used-token',
        isUsed: true,
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      });

      await expect(service.verifyEmail('used-token')).rejects.toThrow(
        new BadRequestException('Verification token already used'),
      );
    });
  });
});
