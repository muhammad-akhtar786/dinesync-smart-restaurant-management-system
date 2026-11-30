import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { SuperAdminGuard } from './super-admin.guard';

describe('SuperAdminGuard', () => {
  let guard: SuperAdminGuard;
  let parentCanActivateSpy: jest.SpyInstance;

  const createMockContext = (user?: { role?: string }): ExecutionContext =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({ user }),
      }),
    }) as unknown as ExecutionContext;

  beforeEach(() => {
    guard = new SuperAdminGuard();
    parentCanActivateSpy = jest.spyOn(
      AuthGuard('admin-jwt').prototype,
      'canActivate',
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should allow SUPER_ADMIN users', async () => {
    parentCanActivateSpy.mockResolvedValue(true);

    const result = await guard.canActivate(
      createMockContext({ role: 'SUPER_ADMIN' }),
    );

    expect(result).toBe(true);
  });

  it('should allow super_admin role case-insensitively', async () => {
    parentCanActivateSpy.mockResolvedValue(true);

    const result = await guard.canActivate(
      createMockContext({ role: 'super_admin' }),
    );

    expect(result).toBe(true);
  });

  it.each(['ADMIN', 'WAITER', 'KITCHEN', 'CUSTOMER', undefined])(
    'should deny non-SUPER_ADMIN role (%s)',
    async (role) => {
      parentCanActivateSpy.mockResolvedValue(true);

      const result = await guard.canActivate(
        createMockContext(role ? { role } : {}),
      );

      expect(result).toBe(false);
    },
  );

  it('should deny when request has no user', async () => {
    parentCanActivateSpy.mockResolvedValue(true);

    const result = await guard.canActivate(createMockContext(undefined));

    expect(result).toBe(false);
  });

  it('should deny when JWT authentication returns false', async () => {
    parentCanActivateSpy.mockResolvedValue(false);

    const result = await guard.canActivate(
      createMockContext({ role: 'SUPER_ADMIN' }),
    );

    expect(result).toBe(false);
  });

  it('should propagate UnauthorizedException from JWT authentication', async () => {
    parentCanActivateSpy.mockRejectedValue(new UnauthorizedException());

    await expect(
      guard.canActivate(createMockContext(undefined)),
    ).rejects.toThrow(UnauthorizedException);
  });
});
