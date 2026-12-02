import { ExecutionContext } from '@nestjs/common';
import { AdminGuard, normalizeStaffRole } from './admin.guard';

describe('AdminGuard', () => {
  const createContext = (user: any): ExecutionContext =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({ user }),
      }),
    }) as unknown as ExecutionContext;

  it('normalizes legacy role names to active canonical role names', () => {
    expect(normalizeStaffRole('RESTAURANT_ADMIN')).toBe('ADMIN');
    expect(normalizeStaffRole('kitchen_staff')).toBe('KITCHEN');
    expect(normalizeStaffRole('MANAGER')).toBe('MANAGER');
    expect(normalizeStaffRole('WAITER')).toBe('WAITER');
    expect(normalizeStaffRole('SUPER_ADMIN')).toBe('SUPER_ADMIN');
    expect(normalizeStaffRole(undefined)).toBeUndefined();
  });

  it.each([
    ['SUPER_ADMIN', 'SUPER_ADMIN'],
    ['ADMIN', 'ADMIN'],
    ['MANAGER', 'MANAGER'],
    ['WAITER', 'WAITER'],
    ['KITCHEN', 'KITCHEN'],
    ['RESTAURANT_ADMIN', 'ADMIN'],
    ['KITCHEN_STAFF', 'KITCHEN'],
  ])('allows %s and normalizes to %s', async (inputRole, expectedRole) => {
    const guard = new AdminGuard();
    jest
      .spyOn(Object.getPrototypeOf(AdminGuard.prototype), 'canActivate')
      .mockResolvedValue(true);

    const request = { user: { role: inputRole } };
    const ctx = {
      switchToHttp: () => ({ getRequest: () => request }),
    } as unknown as ExecutionContext;

    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(request.user.role).toBe(expectedRole);
  });

  it.each(['CUSTOMER', 'UNKNOWN', undefined])(
    'rejects invalid or non-staff role (%s)',
    async (role) => {
      const guard = new AdminGuard();
      jest
        .spyOn(Object.getPrototypeOf(AdminGuard.prototype), 'canActivate')
        .mockResolvedValue(true);

      await expect(
        guard.canActivate(createContext({ role })),
      ).resolves.toBe(false);
    },
  );
});
