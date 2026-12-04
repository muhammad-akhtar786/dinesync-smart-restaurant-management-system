import { AdminAuditLog } from '../admin-auth/entities/admin-audit-log.schema';
import { AdminEmailVerificationToken } from '../admin-auth/entities/admin-email-verification-token.schema';
import { AdminPasswordResetToken } from '../admin-auth/entities/admin-password-reset-token.schema';
import { RefreshToken } from '../admin-auth/entities/refresh-token.schema';
import { EmailVerificationToken } from '../customer-auth/entities/email-verification-token.schema';
import { Customer } from '../customer-auth/entities/customer.schema';
import { PasswordResetToken } from '../customer-auth/entities/password-reset-token.schema';
import { MenuCategory } from '../menu/entities/menu-category.entity';
import { MenuItemModifierGroup } from '../menu/entities/menu-item-modifier.entity';
import { MenuItemPhoto } from '../menu/entities/menu-item-photo.entity';
import { MenuItem } from '../menu/entities/menu-item.entity';
import { ModifierGroup } from '../menu/entities/modifier-group.entity';
import { ModifierOption } from '../menu/entities/modifier-option.entity';
import { Order } from '../order/entities/order.entity';
import { Payment } from '../payments/entities/payment.entity';
import { Review } from '../review/entities/review.schema';
import { Table } from '../table/entities/table.entity';
import { Permission } from '../users/entities/permission.schema';
import { RolePermission } from '../users/entities/role-permission.schema';
import { Role } from '../users/entities/role.schema';
import { UserCredentials } from '../users/entities/user-credentials.schema';
import { Users } from '../users/entities/user.schema';
import { AssistanceRequest } from '../assistance/entities/assistance-request.entity';
import { CustomerNotification } from '../notifications/entities/customer-notification.entity';

export const databaseEntities = [
  Table,
  MenuCategory,
  Users,
  Customer,
  MenuItem,
  MenuItemPhoto,
  ModifierGroup,
  ModifierOption,
  MenuItemModifierGroup,
  Review,
  Order,
  Payment,
  AssistanceRequest,
  CustomerNotification,
  EmailVerificationToken,
  PasswordResetToken,
  AdminEmailVerificationToken,
  AdminPasswordResetToken,
  AdminAuditLog,
  Role,
  Permission,
  RolePermission,
  UserCredentials,
  RefreshToken,
];
