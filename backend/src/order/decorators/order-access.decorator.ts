import { SetMetadata } from '@nestjs/common';
import type { Request } from 'express';

export type OrderRole =
  'CUSTOMER' | 'SUPER_ADMIN' | 'ADMIN' | 'WAITER' | 'KITCHEN';

export type OrderOwnershipMode =
  | 'none'
  | 'create'
  | 'order-by-id'
  | 'order-by-orderId'
  | 'table'
  | 'customer'
  | 'staff-restaurant';

export interface OrderAccessOptions {
  allowGuest?: boolean;
  roles?: OrderRole[];
  ownership?: OrderOwnershipMode;
}

export interface TableSession {
  tableId: string;
  restaurantId: string;
  tableNumber: string;
}

export interface OrderStaffUser {
  userId: string;
  email: string;
  role: string;
  restaurantId: string | null;
  permissions?: string[];
}

export interface OrderCustomerUser {
  userId: string;
  email: string;
  role: string;
  isEmailVerified?: boolean;
}

export type OrderAuthContext =
  | {
      type: 'customer';
      user: OrderCustomerUser;
    }
  | {
      type: 'staff';
      user: OrderStaffUser;
    }
  | {
      type: 'guest';
      tableSession: TableSession;
    };

export interface AuthenticatedOrderRequest extends Request {
  user?: OrderCustomerUser | OrderStaffUser;
  tableSession?: TableSession;
  orderAuth?: OrderAuthContext;
}

export const ORDER_ACCESS_KEY = 'order_access';

export const OrderAccess = (options: OrderAccessOptions) =>
  SetMetadata(ORDER_ACCESS_KEY, options);
