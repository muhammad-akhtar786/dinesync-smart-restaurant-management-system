import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PermissionGuard } from './permission.guard';

describe('PermissionGuard', () => {
  let reflector: jest.Mocked<Pick<Reflector, 'getAllAndOverride'>>;
  let guard: PermissionGuard;

  const createContext = (user: any): ExecutionContext =>
    ({
      getHandler: () => jest.fn(),
      getClass: () => jest.fn(),
      switchToHttp: () => ({
        getRequest: () => ({ user }),
      }),
    }) as unknown as ExecutionContext;

  beforeEach(() => {
    reflector = {
      getAllAndOverride: jest.fn(),
    };
    guard = new PermissionGuard(reflector as unknown as Reflector);
  });

  it('allows access when no permissions are required', () => {
    reflector.getAllAndOverride.mockReturnValue(undefined);
    expect(guard.canActivate(createContext({ permissions: [] }))).toBe(true);
  });

  it('allows access when user has at least one required permission', () => {
    reflector.getAllAndOverride.mockReturnValue(['user:read']);
    expect(
      guard.canActivate(createContext({ permissions: ['user:read'] })),
    ).toBe(true);
  });

  it('denies access when required permission was revoked', () => {
    reflector.getAllAndOverride.mockReturnValue(['user:delete']);
    expect(
      guard.canActivate(createContext({ permissions: ['user:read'] })),
    ).toBe(false);
  });

  it('denies access when user or permissions array is missing', () => {
    reflector.getAllAndOverride.mockReturnValue(['user:read']);
    expect(guard.canActivate(createContext(undefined))).toBe(false);
    expect(guard.canActivate(createContext({ permissions: null }))).toBe(false);
  });
});
