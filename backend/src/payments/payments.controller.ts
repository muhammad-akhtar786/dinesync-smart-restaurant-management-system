import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import { OrderAuthGuard } from '../order/guards/order-auth.guard';
import type { AuthenticatedOrderRequest } from '../order/decorators/order-access.decorator';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { PaymentsService } from './payments.service';

@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Get('capabilities')
  getCapabilities() {
    return this.paymentsService.getCapabilities();
  }

  @Post('create')
  @UseGuards(OrderAuthGuard)
  createPayment(
    @Body() dto: CreatePaymentDto,
    @Req() req: AuthenticatedOrderRequest,
  ) {
    return this.paymentsService.createPayment(dto, req.orderAuth);
  }

  @Get(':paymentId/status')
  @UseGuards(OrderAuthGuard)
  getPaymentStatus(
    @Param('paymentId') paymentId: string,
    @Req() req: AuthenticatedOrderRequest,
  ) {
    return this.paymentsService.getPaymentStatus(paymentId, req.orderAuth);
  }

  @Post('webhook/safepay')
  @HttpCode(HttpStatus.OK)
  handleSafepayWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers() headers: Record<string, string | string[] | undefined>,
    @Body() payload: Record<string, any>,
  ) {
    const rawBody = req.rawBody
      ? req.rawBody.toString('utf8')
      : JSON.stringify(payload ?? {});
    return this.paymentsService.handleSafepayWebhook(rawBody, headers, payload);
  }
}
