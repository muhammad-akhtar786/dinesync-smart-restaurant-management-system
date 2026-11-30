import {
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AdminGuard } from '../../admin-auth/guards/admin.guard';
import { CustomerJwtAuthGuard } from '../../customer-auth/guards/customer-jwt-auth.guard';
import { TableService } from '../../table/table.service';
import {
  AuthenticatedOrderRequest,
  OrderAccessOptions,
} from '../decorators/order-access.decorator';
import { OrderAuthGuard } from './order-auth.guard';

describe('OrderAuthGuard', () => {
  let guard: OrderAuthGuard;
  let reflector: { getAllAndOverride: jest.Mock };
  let customerJwtAuthGuard: { canActivate: jest.Mock };
  let adminGuard: { canActivate: jest.Mock };
  let tableService: { verifyQrToken: jest.Mock };

  const createContext = (
    requestOverrides: Partial<AuthenticatedOrderRequest> = {},
  ): { context: ExecutionContext; request: AuthenticatedOrderRequest } => {
    const request = {
      headers: {},
      query: {},
      ...requestOverrides,
    } as AuthenticatedOrderRequest;

    const context = {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => request,
      }),
    } as unknown as ExecutionContext;

    return { context, request };
  };

  const setMetadata = (options: OrderAccessOptions) => {
    reflector.getAllAndOverride.mockReturnValue(options);
  };

  beforeEach(() => {
    reflector = { getAllAndOverride: jest.fn().mockReturnValue({}) };
    customerJwtAuthGuard = { canActivate: jest.fn() };
    adminGuard = { canActivate: jest.fn() };
    tableService = { verifyQrToken: jest.fn() };

    guard = new OrderAuthGuard(
      reflector as unknown as Reflector,
      customerJwtAuthGuard as unknown as CustomerJwtAuthGuard,
      adminGuard as unknown as AdminGuard,
      tableService as unknown as TableService,
    );
  });

  it('rejects unauthenticated requests when no bearer or table token is provided', async () => {
    setMetadata({ allowGuest: true });
    const { context } = createContext();

    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('authenticates a valid customer JWT', async () => {
    setMetadata({ allowGuest: false, roles: ['CUSTOMER'] });
    const { context, request } = createContext({
      headers: { authorization: 'Bearer valid-customer-token' },
    });

    customerJwtAuthGuard.canActivate.mockImplementation(() => {
      request.user = {
        userId: 'cust-1',
        email: 'cust@example.com',
        role: 'customer',
      };
      return Promise.resolve(true);
    });

    const result = await guard.canActivate(context);

    expect(result).toBe(true);
    expect(request.orderAuth).toEqual({
      type: 'customer',
      user: {
        userId: 'cust-1',
        email: 'cust@example.com',
        role: 'customer',
      },
    });
    expect(adminGuard.canActivate).not.toHaveBeenCalled();
  });

  it('falls back to AdminGuard for staff JWT when customer JWT fails', async () => {
    setMetadata({ allowGuest: false, roles: ['ADMIN', 'WAITER'] });
    const { context, request } = createContext({
      headers: { authorization: 'Bearer valid-staff-token' },
    });

    customerJwtAuthGuard.canActivate.mockRejectedValue(
      new UnauthorizedException('Customer no longer exists'),
    );
    adminGuard.canActivate.mockImplementation(() => {
      request.user = {
        userId: 'waiter-1',
        email: 'waiter@example.com',
        role: 'WAITER',
        restaurantId: 'rest-1',
      };
      return Promise.resolve(true);
    });

    const result = await guard.canActivate(context);

    expect(result).toBe(true);
    expect(request.orderAuth).toEqual({
      type: 'staff',
      user: {
        userId: 'waiter-1',
        email: 'waiter@example.com',
        role: 'WAITER',
        restaurantId: 'rest-1',
      },
    });
  });

  it('rejects when both customer and admin guards fail', async () => {
    setMetadata({ allowGuest: true });
    const { context } = createContext({
      headers: {
        authorization: 'Bearer invalid-token',
        'x-table-token': 'valid-table-token',
      },
    });

    tableService.verifyQrToken.mockResolvedValue({
      id: 'table-1',
      restaurantId: 'rest-1',
      tableNumber: 'T1',
      status: 'active',
    });
    customerJwtAuthGuard.canActivate.mockRejectedValue(
      new UnauthorizedException(),
    );
    adminGuard.canActivate.mockRejectedValue(new UnauthorizedException());

    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('rejects authenticated caller lacking required role', async () => {
    setMetadata({ allowGuest: false, roles: ['ADMIN'] });
    const { context, request } = createContext({
      headers: { authorization: 'Bearer valid-customer-token' },
    });

    customerJwtAuthGuard.canActivate.mockImplementation(() => {
      request.user = {
        userId: 'cust-1',
        email: 'cust@example.com',
        role: 'customer',
      };
      return Promise.resolve(true);
    });

    await expect(guard.canActivate(context)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('allows guest with active table token when allowGuest is true', async () => {
    setMetadata({ allowGuest: true, roles: ['CUSTOMER', 'ADMIN'] });
    const { context, request } = createContext({
      headers: { 'x-table-token': 'valid-qr-token' },
    });

    tableService.verifyQrToken.mockResolvedValue({
      id: 'table-1',
      restaurantId: 'rest-1',
      tableNumber: 'T1',
      status: 'active',
    });

    const result = await guard.canActivate(context);

    expect(result).toBe(true);
    expect(request.orderAuth).toEqual({
      type: 'guest',
      tableSession: {
        tableId: 'table-1',
        restaurantId: 'rest-1',
        tableNumber: 'T1',
      },
    });
  });

  it('rejects guest table token when allowGuest is false', async () => {
    setMetadata({ allowGuest: false, roles: ['CUSTOMER', 'ADMIN'] });
    const { context } = createContext({
      headers: { 'x-table-token': 'valid-qr-token' },
    });

    tableService.verifyQrToken.mockResolvedValue({
      id: 'table-1',
      restaurantId: 'rest-1',
      tableNumber: 'T1',
      status: 'active',
    });

    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('rejects inactive table tokens', async () => {
    setMetadata({ allowGuest: true });
    const { context } = createContext({
      headers: { 'x-table-token': 'inactive-table-qr-token' },
    });

    tableService.verifyQrToken.mockResolvedValue({
      id: 'table-1',
      restaurantId: 'rest-1',
      tableNumber: 'T1',
      status: 'inactive',
    });

    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
  });
});
