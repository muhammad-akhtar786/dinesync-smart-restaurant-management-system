import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { Order, OrderStatus } from '../order/entities/order.entity';
import { OrderGateway } from '../order/order.gateway';
import { AuthenticatedOrderRequest } from '../order/decorators/order-access.decorator';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { Payment, PaymentMethod, PaymentStatus } from './entities/payment.entity';
import { SafepayService } from './safepay.service';

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    @InjectRepository(Payment)
    private readonly paymentRepository: Repository<Payment>,
    @InjectRepository(Order)
    private readonly orderRepository: Repository<Order>,
    private readonly safepayService: SafepayService,
    private readonly orderGateway: OrderGateway,
    private readonly dataSource: DataSource,
    private readonly configService: ConfigService,
  ) {}

  getCapabilities() {
    return this.safepayService.getCapabilities();
  }

  private async findOrderOrThrow(rawOrderId: string): Promise<Order> {
    const trimmed = String(rawOrderId).trim();
    let order: Order | null = null;
    if (/^\d+$/.test(trimmed)) {
      order = await this.orderRepository.findOne({
        where: { id: Number(trimmed), isDeleted: false },
      });
    }
    if (!order) {
      order = await this.orderRepository.findOne({
        where: { orderId: trimmed, isDeleted: false },
      });
    }
    if (!order) {
      throw new NotFoundException(`Order not found: ${trimmed}`);
    }
    return order;
  }

  private assertOrderAccess(
    order: Order,
    auth?: AuthenticatedOrderRequest['orderAuth'],
  ): void {
    if (!auth) {
      throw new UnauthorizedException('Authentication required');
    }
    if (auth.type === 'customer') {
      if (order.customer_id && order.customer_id !== auth.user.userId) {
        throw new ForbiddenException('You do not have access to this order');
      }
      return;
    }
    if (auth.type === 'guest') {
      if (order.table_id !== auth.tableSession.tableId) {
        throw new ForbiddenException('You do not have access to this order');
      }
      return;
    }
    if (auth.type === 'staff') {
      if (
        auth.user.restaurantId &&
        order.restaurantId &&
        auth.user.restaurantId !== order.restaurantId
      ) {
        throw new ForbiddenException('You do not have access to this order');
      }
    }
  }

  async createPayment(
    dto: CreatePaymentDto,
    auth?: AuthenticatedOrderRequest['orderAuth'],
  ) {
    const order = await this.findOrderOrThrow(dto.orderId);
    this.assertOrderAccess(order, auth);

    if (order.isPaid) {
      throw new BadRequestException('Order is already paid');
    }

    if (
      order.status === OrderStatus.CANCELLED ||
      order.status === OrderStatus.REJECTED
    ) {
      throw new BadRequestException(
        `Order in status ${order.status} is not eligible for payment`,
      );
    }

    const method = dto.method || PaymentMethod.CARD;
    if (method === PaymentMethod.RAAST && !this.safepayService.getCapabilities().raast) {
      throw new BadRequestException(
        'Raast Dynamic QR is not enabled for this merchant in sandbox',
      );
    }

    const existingActive = await this.paymentRepository.findOne({
      where: {
        orderId: order.id,
        status: In([PaymentStatus.PENDING, PaymentStatus.PROCESSING]),
      },
    });

    if (existingActive) {
      throw new ConflictException(
        'An active payment session already exists for this order',
      );
    }

    const payableAmount = Number(order.finalTotal ?? order.total);
    if (!Number.isFinite(payableAmount) || payableAmount <= 0) {
      throw new BadRequestException('Order payable amount must be greater than zero');
    }

    const currency = 'PKR';
    const frontendUrl =
      this.configService.get<string>('CUSTOMER_FRONTEND_URL') ||
      'http://localhost:4000';

    const payment = this.paymentRepository.create({
      orderId: order.id,
      provider: 'safepay',
      amount: payableAmount,
      currency,
      method,
      status: PaymentStatus.PENDING,
    });
    const savedPayment = await this.paymentRepository.save(payment);

    const redirectUrl =
      dto.redirectUrl ||
      `${frontendUrl}/payment/safepay-return?paymentId=${savedPayment.id}&orderId=${order.orderId}`;
    const cancelUrl =
      dto.cancelUrl ||
      `${frontendUrl}/payment/safepay-return?paymentId=${savedPayment.id}&orderId=${order.orderId}&cancelled=true`;

    try {
      const session = await this.safepayService.createCheckoutSession({
        amount: payableAmount,
        currency,
        orderId: order.orderId,
        redirectUrl,
        cancelUrl,
      });

      savedPayment.trackerToken = session.trackerToken;
      await this.paymentRepository.save(savedPayment);

      return {
        paymentId: savedPayment.id,
        orderId: order.orderId,
        trackerToken: session.trackerToken,
        checkoutUrl: session.checkoutUrl,
        amount: payableAmount,
        currency,
        method,
        status: savedPayment.status,
      };
    } catch (error) {
      savedPayment.status = PaymentStatus.FAILED;
      await this.paymentRepository.save(savedPayment);
      this.logger.error(
        `Failed to create Safepay session for order ${order.orderId}`,
        error instanceof Error ? error.stack : undefined,
      );
      throw error;
    }
  }

  async getPaymentStatus(
    paymentId: string,
    auth?: AuthenticatedOrderRequest['orderAuth'],
  ) {
    const payment = await this.paymentRepository.findOne({
      where: { id: paymentId },
      relations: ['order'],
    });

    if (!payment) {
      throw new NotFoundException('Payment not found');
    }

    this.assertOrderAccess(payment.order, auth);

    return {
      paymentId: payment.id,
      orderId: payment.order.orderId,
      provider: payment.provider,
      method: payment.method,
      amount: Number(payment.amount),
      currency: payment.currency,
      status: payment.status,
      paidAt: payment.paidAt,
      orderPaid: payment.order.isPaid,
    };
  }

  async handleSafepayWebhook(
    rawBody: string,
    headers: Record<string, string | string[] | undefined>,
    payload: Record<string, any>,
  ) {
    const signature = String(headers['x-sfpy-signature'] || '');
    const timestamp = headers['x-sfpy-timestamp']
      ? String(headers['x-sfpy-timestamp'])
      : undefined;
    const eventId = String(
      headers['x-sfpy-event-id'] || payload?.id || payload?.data?.id || '',
    );
    const eventType = String(
      headers['x-sfpy-event-type'] || payload?.type || payload?.event || '',
    );

    const isValid = this.safepayService.verifyWebhookSignature(
      rawBody,
      signature,
      timestamp,
    );
    if (!isValid) {
      this.logger.warn('Rejected Safepay webhook with invalid signature');
      throw new UnauthorizedException('Invalid webhook signature');
    }

    if (eventId) {
      const duplicateEvent = await this.paymentRepository.findOne({
        where: { webhookEventId: eventId },
      });
      if (duplicateEvent) {
        return { received: true, duplicate: true };
      }
    }

    const trackerToken: string | undefined =
      payload?.data?.tracker?.token ||
      payload?.data?.tracker ||
      payload?.tracker?.token ||
      payload?.tracker;

    if (!trackerToken) {
      throw new BadRequestException('Missing tracker token in webhook payload');
    }

    const payment = await this.paymentRepository.findOne({
      where: { trackerToken },
      relations: ['order'],
    });

    if (!payment) {
      throw new NotFoundException(`Payment not found for tracker ${trackerToken}`);
    }

    if (payment.status === PaymentStatus.PAID) {
      return { received: true, duplicate: true };
    }

    const webhookAmountRaw = payload?.data?.amount ?? payload?.amount;
    if (webhookAmountRaw !== undefined) {
      const webhookAmount = Number(webhookAmountRaw) / 100;
      const expectedAmount = Number(payment.amount);
      if (Math.abs(webhookAmount - expectedAmount) > 0.01) {
        throw new BadRequestException('Webhook amount mismatch');
      }
    }

    const webhookCurrency = payload?.data?.currency ?? payload?.currency;
    if (
      webhookCurrency &&
      String(webhookCurrency).toUpperCase() !== payment.currency.toUpperCase()
    ) {
      throw new BadRequestException('Webhook currency mismatch');
    }

    let shouldEmitConfirmation = false;

    await this.dataSource.transaction(async (manager) => {
      const lockedPayment = await manager.findOne(Payment, {
        where: { id: payment.id },
      });
      const lockedOrder = await manager.findOne(Order, {
        where: { id: payment.orderId },
      });

      if (!lockedPayment || !lockedOrder) {
        throw new NotFoundException('Payment or order not found');
      }

      if (lockedPayment.status === PaymentStatus.PAID) {
        return;
      }

      if (eventId) {
        lockedPayment.webhookEventId = eventId;
      }

      if (eventType === 'payment.succeeded') {
        const now = new Date();
        lockedPayment.status = PaymentStatus.PAID;
        lockedPayment.paidAt = now;

        lockedOrder.isPaid = true;
        lockedOrder.paidAt = now.toISOString();
        lockedOrder.paymentMethod = 'safepay';

        await manager.save(Order, lockedOrder);
        await manager.save(Payment, lockedPayment);
        shouldEmitConfirmation = true;
      } else if (eventType === 'payment.failed') {
        lockedPayment.status = PaymentStatus.FAILED;
        await manager.save(Payment, lockedPayment);
      } else if (eventType === 'payment.expired') {
        lockedPayment.status = PaymentStatus.EXPIRED;
        await manager.save(Payment, lockedPayment);
      } else {
        await manager.save(Payment, lockedPayment);
      }
    });

    if (shouldEmitConfirmation) {
      this.orderGateway.emitPaymentConfirmed({
        orderId: payment.order.orderId,
        paymentId: payment.id,
        restaurantId: payment.order.restaurantId,
      });
    }

    return { received: true, eventType };
  }
}
