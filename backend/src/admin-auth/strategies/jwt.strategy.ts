import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { Users, UserStatus } from '../../users/entities/user.schema';

type AdminJwtPayload = {
  sub: string;
  email: string;
  permissions?: string[];
};

@Injectable()
export class AdminJwtStrategy extends PassportStrategy(Strategy, 'admin-jwt') {
  constructor(
    @InjectRepository(Users)
    private userRepo: Repository<Users>,
    private configService: ConfigService,
  ) {
    const jwtSecret = configService.get<string>('JWT_SECRET');
    if (!jwtSecret) {
      throw new Error('JWT_SECRET is required');
    }

    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: jwtSecret,
    });
  }

  async validate(payload: AdminJwtPayload) {
    // Check if user still exists and is ACTIVE, and reload role permissions from DB
    const user = await this.userRepo.findOne({
      where: { id: payload.sub },
      relations: [
        'role',
        'role.rolePermissions',
        'role.rolePermissions.permission',
      ],
    });

    if (!user) {
      throw new UnauthorizedException('User no longer exists');
    }

    if (user.status === UserStatus.SUSPENDED) {
      throw new UnauthorizedException('Your account has been suspended. Please contact admin.');
    }

    if (user.status === UserStatus.DELETED) {
      throw new UnauthorizedException('Your account has been deleted.');
    }

    if (user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException('Account is not active');
    }

    if (!user.isEmailVerified) {
      throw new UnauthorizedException(
        'Please verify your email before accessing this resource.',
      );
    }

    if (!user.role) {
      throw new UnauthorizedException('User role is not assigned');
    }

    const permissions = (user.role.rolePermissions ?? [])
      .map((rp) => rp.permission?.code)
      .filter((code): code is string => Boolean(code));

    return {
      sub: payload.sub,
      userId: payload.sub,
      email: payload.email,
      role: user.role.code,
      permissions,
      restaurantId: user.restaurantId,
    };
  }
}

