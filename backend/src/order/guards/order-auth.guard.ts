import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AdminGuard } from '../../admin-auth/guards/admin.guard';
import { CustomerJwtAuthGuard } from '../../customer-auth/guards/customer-jwt-auth.guard';
import { TableService } from '../../table/table.service';
import {
  AuthenticatedOrderRequest,
  ORDER_ACCESS_KEY,
  OrderAccessOptions,
  OrderAuthContext,
  OrderRole,
  OrderStaffUser,
} from '../decorators/order-access.decorator';

@Injectable()
export class OrderAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly customerJwtAuthGuard: CustomerJwtAuthGuard,
    private readonly adminGuard: AdminGuard,
    private readonly tableService: TableService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const options =
      this.reflector.getAllAndOverride<OrderAccessOptions>(ORDER_ACCESS_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? {};

    const request = context
      .switchToHttp()
      .getRequest<AuthenticatedOrderRequest>();

    const tableToken = this.extractTableToken(request);
    if (tableToken) {
      const table = await this.tableService.verifyQrToken(tableToken);
      if (!table || table.status !== 'active') {
        throw new UnauthorizedException('Invalid or inactive table token');
      }
      request.tableSession = {
        tableId: table.id,
        restaurantId: table.restaurantId,
        tableNumber: table.tableNumber,
      };
    }

    const authHeader = request.headers.authorization;
    let orderAuth: OrderAuthContext;

    if (authHeader) {
      orderAuth = await this.authenticateBearer(context, request);
    } else if (options.allowGuest && request.tableSession) {
      orderAuth = {
        type: 'guest',
        tableSession: request.tableSession,
      };
    } else {
      throw new UnauthorizedException('Authentication required');
    }

    this.enforceRoleAccess(orderAuth, options);
    request.orderAuth = orderAuth;
    return true;
  }

  private async authenticateBearer(
    context: ExecutionContext,
    request: AuthenticatedOrderRequest,
  ): Promise<OrderAuthContext> {
    try {
      const isCustomer = await this.customerJwtAuthGuard.canActivate(context);
      if (isCustomer && request.user) {
        return {
          type: 'customer',
          user: request.user,
        };
      }
    } catch {
      // Fall through to admin/staff JWT verification
    }

    request.user = undefined;

    let isStaff = false;
    try {
      isStaff = await this.adminGuard.canActivate(context);
    } catch {
      throw new UnauthorizedException(
        'Invalid or expired authentication token',
      );
    }

    if (!isStaff) {
      if (request.user) {
        throw new ForbiddenException('Insufficient staff role permissions');
      }
      throw new UnauthorizedException(
        'Invalid or expired authentication token',
      );
    }

    return {
      type: 'staff',
      user: request.user as OrderStaffUser,
    };
  }

  private enforceRoleAccess(
    orderAuth: OrderAuthContext,
    options: OrderAccessOptions,
  ): void {
    if (!options.roles || options.roles.length === 0) {
      return;
    }

    if (orderAuth.type === 'guest') {
      if (!options.allowGuest) {
        throw new UnauthorizedException('Authentication required');
      }
      return;
    }

    const callerRole: OrderRole =
      orderAuth.type === 'customer'
        ? 'CUSTOMER'
        : (orderAuth.user.role?.toUpperCase() as OrderRole);

    if (!options.roles.includes(callerRole)) {
      throw new ForbiddenException(
        'You do not have permission to access this resource',
      );
    }
  }

  private normalizeTableToken(value?: string): string | undefined {
    const trimmed = value?.trim();
    if (!trimmed || trimmed === 'null' || trimmed === 'undefined') {
      return undefined;
    }
    return trimmed;
  }

  private extractTableToken(
    request: AuthenticatedOrderRequest,
  ): string | undefined {
    const headerValue = request.headers['x-table-token'];
    if (typeof headerValue === 'string') {
      const normalized = this.normalizeTableToken(headerValue);
      if (normalized) return normalized;
    }
    if (Array.isArray(headerValue) && headerValue.length > 0) {
      const normalized = this.normalizeTableToken(headerValue[0]);
      if (normalized) return normalized;
    }

    const queryToken = request.query?.token;
    if (typeof queryToken === 'string') {
      const normalized = this.normalizeTableToken(queryToken);
      if (normalized) return normalized;
    }

    return undefined;
  }
}
