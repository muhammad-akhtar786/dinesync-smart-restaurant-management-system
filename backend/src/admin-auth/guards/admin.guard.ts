import { Injectable, ExecutionContext } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

const LEGACY_ROLE_ALIASES: Record<string, string> = {
  RESTAURANT_ADMIN: 'ADMIN',
  KITCHEN_STAFF: 'KITCHEN',
};

export const VALID_STAFF_ROLES = [
  'SUPER_ADMIN',
  'ADMIN',
  'MANAGER',
  'WAITER',
  'KITCHEN',
] as const;

export function normalizeStaffRole(role?: string | null): string | undefined {
  if (!role) {
    return undefined;
  }
  const upperRole = role.toUpperCase();
  return LEGACY_ROLE_ALIASES[upperRole] ?? upperRole;
}

@Injectable()
export class AdminGuard extends AuthGuard('admin-jwt') {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    // First check if JWT is valid
    const canActivate = await super.canActivate(context);
    if (!canActivate) {
      return false;
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user;
    const normalizedRole = normalizeStaffRole(user?.role);

    if (
      !user ||
      !normalizedRole ||
      !(VALID_STAFF_ROLES as readonly string[]).includes(normalizedRole)
    ) {
      return false;
    }

    user.role = normalizedRole;
    return true;
  }
}
