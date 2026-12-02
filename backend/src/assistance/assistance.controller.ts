import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AssistanceService } from './assistance.service';
import { CreateAssistanceDto } from './dto/create-assistance.dto';
import { AssistanceRequestStatus } from './entities/assistance-request.entity';
import { OrderAuthGuard } from '../order/guards/order-auth.guard';
import {
  OrderAccess,
  type AuthenticatedOrderRequest,
} from '../order/decorators/order-access.decorator';
import { AdminGuard } from '../admin-auth/guards/admin.guard';
import { CurrentUser } from '../customer-auth/decorators/current-user.decorator';
import type { AuthUser } from '../customer-auth/interfaces/auth-user.interface';

@Controller('api/assistance')
export class AssistanceController {
  constructor(private readonly assistanceService: AssistanceService) {}

  @Post()
  @UseGuards(OrderAuthGuard)
  @OrderAccess({
    allowGuest: true,
    roles: ['CUSTOMER', 'SUPER_ADMIN', 'ADMIN', 'WAITER'],
    ownership: 'none',
  })
  @HttpCode(HttpStatus.CREATED)
  async createRequest(
    @Body() dto: CreateAssistanceDto,
    @Req() req: AuthenticatedOrderRequest,
  ) {
    const data = await this.assistanceService.createRequest(
      dto,
      req.orderAuth,
      req.tableSession,
    );
    return {
      success: true,
      data,
    };
  }

  @Get()
  @UseGuards(AdminGuard)
  async getRestaurantRequests(
    @CurrentUser() user: AuthUser,
    @Query('status') status?: AssistanceRequestStatus,
  ) {
    const data = await this.assistanceService.getRestaurantRequests(
      user.restaurantId,
      status,
    );
    return {
      success: true,
      data,
    };
  }

  @Put(':id/acknowledge')
  @UseGuards(AdminGuard)
  @HttpCode(HttpStatus.OK)
  async acknowledgeRequest(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    const data = await this.assistanceService.acknowledgeRequest(
      id,
      user.restaurantId,
      user.userId,
    );
    return {
      success: true,
      data,
    };
  }

  @Put(':id/resolve')
  @UseGuards(AdminGuard)
  @HttpCode(HttpStatus.OK)
  async resolveRequest(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    const data = await this.assistanceService.resolveRequest(
      id,
      user.restaurantId,
      user.userId,
    );
    return {
      success: true,
      data,
    };
  }
}
