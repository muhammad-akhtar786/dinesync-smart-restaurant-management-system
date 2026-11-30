import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import type { App } from 'supertest/types';
import { Users, UserStatus } from '../users/entities/user.schema';
import { AdminAuthController } from './admin-auth.controller';
import { AdminAuthService } from './admin-auth.service';
import { SuperAdminGuard } from './guards/super-admin.guard';
import { AdminJwtStrategy } from './strategies/jwt.strategy';

describe('AdminAuthController (Security & Authorization)', () => {
  let app: INestApplication<App>;
  let jwtService: JwtService;
  let mockUserRepo: { findOne: jest.Mock };
  let mockAdminAuthService: {
    signup: jest.Mock;
    registerRestaurant: jest.Mock;
    login: jest.Mock;
  };

  const jwtSecret = 'test-admin-auth-secret';

  beforeEach(async () => {
    mockUserRepo = {
      findOne: jest.fn(),
    };
    mockAdminAuthService = {
      signup: jest.fn().mockResolvedValue({
        message:
          'Account created successfully. Please check your email to verify your account.',
        requiresEmailVerification: true,
        user: {
          id: 'new-admin-1',
          email: 'newadmin@restaurant.com',
          fullName: 'New Admin',
          role: 'ADMIN',
          restaurantId: 'rest_123',
          isEmailVerified: false,
        },
      }),
      registerRestaurant: jest.fn().mockResolvedValue({
        message:
          'Account created successfully. Please check your email to verify your account.',
        requiresEmailVerification: true,
        user: {
          id: 'new-admin-1',
          email: 'newrestaurant@example.com',
          fullName: 'New Restaurant',
          role: 'ADMIN',
          restaurantId: 'restaurant-uuid',
          isEmailVerified: false,
        },
      }),
      login: jest.fn(),
    };

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        PassportModule,
        JwtModule.register({
          secret: jwtSecret,
          signOptions: { expiresIn: '15m' },
        }),
      ],
      controllers: [AdminAuthController],
      providers: [
        { provide: AdminAuthService, useValue: mockAdminAuthService },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) =>
              key === 'JWT_SECRET' ? jwtSecret : 'test',
            ),
          },
        },
        { provide: getRepositoryToken(Users), useValue: mockUserRepo },
        AdminJwtStrategy,
        SuperAdminGuard,
      ],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();

    jwtService = moduleFixture.get<JwtService>(JwtService);
  });

  afterEach(async () => {
    await app.close();
  });

  const validSignupPayload = {
    email: 'newadmin@restaurant.com',
    password: 'Password123!',
    fullName: 'New Restaurant Admin',
  };
  const validRestaurantSignupPayload = {
    email: 'newrestaurant@example.com',
    password: 'Password123!',
    restaurantName: 'New Restaurant',
  };

  const signTokenForUser = async (
    roleCode: string,
    overrides: Partial<Users> = {},
  ) => {
    const userId = `user-${roleCode.toLowerCase()}`;
    mockUserRepo.findOne.mockResolvedValue({
      id: userId,
      email: `${roleCode.toLowerCase()}@restaurant.com`,
      status: UserStatus.ACTIVE,
      isEmailVerified: true,
      restaurantId: roleCode === 'SUPER_ADMIN' ? 'system' : 'rest_1',
      role: { code: roleCode },
      ...overrides,
    });

    return jwtService.signAsync({
      sub: userId,
      email: `${roleCode.toLowerCase()}@restaurant.com`,
      role: roleCode,
    });
  };

  it('rejects unauthenticated public signup requests with 401 Unauthorized', async () => {
    await request(app.getHttpServer())
      .post('/admin-auth/signup')
      .send(validSignupPayload)
      .expect(401);

    expect(mockAdminAuthService.signup).not.toHaveBeenCalled();
  });

  it('allows public restaurant registration with the fixed ADMIN role', async () => {
    const response = await request(app.getHttpServer())
      .post('/admin-auth/register')
      .send(validRestaurantSignupPayload)
      .expect(201);

    expect(mockAdminAuthService.registerRestaurant).toHaveBeenCalledWith(
      validRestaurantSignupPayload,
    );
    expect(response.body.user.role).toBe('ADMIN');
    expect(response.body).not.toHaveProperty('access_token');
    expect(response.body).not.toHaveProperty('refresh_token');
  });

  it('rejects role assignment in public restaurant registration', async () => {
    await request(app.getHttpServer())
      .post('/admin-auth/register')
      .send({ ...validRestaurantSignupPayload, role: 'SUPER_ADMIN' })
      .expect(400);

    expect(mockAdminAuthService.registerRestaurant).not.toHaveBeenCalled();
  });

  it('rejects public signup with roleCode escalation payload with 401 Unauthorized', async () => {
    await request(app.getHttpServer())
      .post('/admin-auth/signup')
      .send({ ...validSignupPayload, roleCode: 'SUPER_ADMIN' })
      .expect(401);

    expect(mockAdminAuthService.signup).not.toHaveBeenCalled();
  });

  it('rejects invalid bearer token with 401 Unauthorized', async () => {
    await request(app.getHttpServer())
      .post('/admin-auth/signup')
      .set('Authorization', 'Bearer invalid.jwt.token')
      .send(validSignupPayload)
      .expect(401);

    expect(mockAdminAuthService.signup).not.toHaveBeenCalled();
  });

  it.each(['ADMIN', 'WAITER', 'KITCHEN'])(
    'rejects authenticated non-SUPER_ADMIN (%s) with 403 Forbidden',
    async (roleCode) => {
      const token = await signTokenForUser(roleCode);

      await request(app.getHttpServer())
        .post('/admin-auth/signup')
        .set('Authorization', `Bearer ${token}`)
        .send(validSignupPayload)
        .expect(403);

      expect(mockAdminAuthService.signup).not.toHaveBeenCalled();
    },
  );

  it('rejects unverified SUPER_ADMIN token with 401 Unauthorized', async () => {
    const token = await signTokenForUser('SUPER_ADMIN', {
      isEmailVerified: false,
    });

    await request(app.getHttpServer())
      .post('/admin-auth/signup')
      .set('Authorization', `Bearer ${token}`)
      .send(validSignupPayload)
      .expect(401);

    expect(mockAdminAuthService.signup).not.toHaveBeenCalled();
  });

  it.each([UserStatus.SUSPENDED, UserStatus.DELETED])(
    'rejects inactive SUPER_ADMIN (%s) with 401 Unauthorized',
    async (status) => {
      const token = await signTokenForUser('SUPER_ADMIN', { status });

      await request(app.getHttpServer())
        .post('/admin-auth/signup')
        .set('Authorization', `Bearer ${token}`)
        .send(validSignupPayload)
        .expect(401);

      expect(mockAdminAuthService.signup).not.toHaveBeenCalled();
    },
  );

  it('rejects roleCode manipulation even from authorized SUPER_ADMIN with 400 Bad Request', async () => {
    const token = await signTokenForUser('SUPER_ADMIN');

    await request(app.getHttpServer())
      .post('/admin-auth/signup')
      .set('Authorization', `Bearer ${token}`)
      .send({ ...validSignupPayload, roleCode: 'SUPER_ADMIN' })
      .expect(400);

    expect(mockAdminAuthService.signup).not.toHaveBeenCalled();
  });

  it('allows authorized SUPER_ADMIN to create an ADMIN account without issuing tokens', async () => {
    const token = await signTokenForUser('SUPER_ADMIN');

    const response = await request(app.getHttpServer())
      .post('/admin-auth/signup')
      .set('Authorization', `Bearer ${token}`)
      .send(validSignupPayload)
      .expect(201);

    expect(mockAdminAuthService.signup).toHaveBeenCalledWith(validSignupPayload);
    expect(response.body).not.toHaveProperty('access_token');
    expect(response.body).not.toHaveProperty('refresh_token');
    expect(response.body).toEqual(
      expect.objectContaining({
        requiresEmailVerification: true,
        user: expect.objectContaining({
          email: validSignupPayload.email,
          role: 'ADMIN',
          isEmailVerified: false,
        }) as unknown,
      }),
    );
  });
});
