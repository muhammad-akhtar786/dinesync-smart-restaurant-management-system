import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { PaymentsService } from './payments.service';
import { Payment, PaymentStatus } from './entities/payment.entity';
import { Order, OrderStatus } from '../order/entities/order.entity';
import { SafepayService } from './safepay.service';
import { OrderGateway } from '../order/order.gateway';

describe('PaymentsService', () => {
  let service: PaymentsService;

  const mockPaymentRepo = {
    findOne: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
  };

  const mockOrderRepo = {
    findOne: jest.fn(),
  };

  const mockSafepayService = {
    getCapabilities: jest.fn().mockReturnValue({
      provider: 'safepay',
      environment: 'sandbox',
      card: true,
      raast: false,
    }),
    createCheckoutSession: jest.fn(),
    verifyWebhookSignature: jest.fn(),
  };

  const mockOrderGateway = {
    emitPaymentConfirmed: jest.fn(),
  };

  const mockManager = {
    findOne: jest.fn(),
    save: jest.fn(),
  };

  const mockDataSource = {
    transaction: jest.fn((cb) => cb(mockManager)),
  };

  const mockConfigService = {
    get: jest.fn((key: string) =>
      key === 'CUSTOMER_FRONTEND_URL' ? 'http://localhost:4000' : undefined,
    ),
  };

  const customerAuth = {
    type: 'customer' as const,
    user: { userId: 'cust-1', email: 'c@test.com', role: 'CUSTOMER' },
  };

  const sampleOrder = {
    id: 10,
    orderId: 'order-100',
    customer_id: 'cust-1',
    restaurantId: 'rest-1',
    total: 1500,
    finalTotal: 1500,
    isPaid: false,
    status: OrderStatus.ACCEPTED,
    isDeleted: false,
  } as unknown as Order;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PaymentsService,
        { provide: getRepositoryToken(Payment), useValue: mockPaymentRepo },
        { provide: getRepositoryToken(Order), useValue: mockOrderRepo },
        { provide: SafepayService, useValue: mockSafepayService },
        { provide: OrderGateway, useValue: mockOrderGateway },
        { provide: DataSource, useValue: mockDataSource },
        { provide: ConfigService, useValue: mockConfigService },
      ],
    }).compile();

    service = module.get<PaymentsService>(PaymentsService);
  });

  it('creates a payment using server-side order amount', async () => {
    mockOrderRepo.findOne.mockResolvedValue(sampleOrder);
    mockPaymentRepo.findOne.mockResolvedValue(null);
    mockPaymentRepo.create.mockImplementation((x) => ({ id: 'pay-1', ...x }));
    mockPaymentRepo.save.mockImplementation(async (x) => x);
    mockSafepayService.createCheckoutSession.mockResolvedValue({
      trackerToken: 'track_123',
      authToken: 'tbt_123',
      checkoutUrl: 'https://sandbox.api.getsafepay.com/checkout?tracker=track_123',
    });

    const result = await service.createPayment(
      { orderId: 'order-100', method: 'card' },
      customerAuth,
    );

    expect(result.paymentId).toBe('pay-1');
    expect(result.amount).toBe(1500);
    expect(result.trackerToken).toBe('track_123');
    expect(result.checkoutUrl).toContain('sandbox.api.getsafepay.com');
  });

  it('throws NotFoundException for invalid order', async () => {
    mockOrderRepo.findOne.mockResolvedValue(null);
    await expect(
      service.createPayment({ orderId: 'missing' }, customerAuth),
    ).rejects.toThrow(NotFoundException);
  });

  it('throws ForbiddenException for unauthorized order access', async () => {
    mockOrderRepo.findOne.mockResolvedValue({
      ...sampleOrder,
      customer_id: 'other-cust',
    });
    await expect(
      service.createPayment({ orderId: 'order-100' }, customerAuth),
    ).rejects.toThrow(ForbiddenException);
  });

  it('throws ConflictException for duplicate active payment request', async () => {
    mockOrderRepo.findOne.mockResolvedValue(sampleOrder);
    mockPaymentRepo.findOne.mockResolvedValue({
      id: 'pay-existing',
      status: PaymentStatus.PENDING,
    });
    await expect(
      service.createPayment({ orderId: 'order-100' }, customerAuth),
    ).rejects.toThrow(ConflictException);
  });

  it('processes verified payment.succeeded webhook and emits payment_confirmed', async () => {
    mockSafepayService.verifyWebhookSignature.mockReturnValue(true);
    mockPaymentRepo.findOne
      .mockResolvedValueOnce(null) // duplicate event check
      .mockResolvedValueOnce({
        id: 'pay-1',
        orderId: 10,
        amount: 1500,
        currency: 'PKR',
        status: PaymentStatus.PENDING,
        order: sampleOrder,
      });

    mockManager.findOne
      .mockResolvedValueOnce({
        id: 'pay-1',
        orderId: 10,
        status: PaymentStatus.PENDING,
      })
      .mockResolvedValueOnce({ ...sampleOrder });
    mockManager.save.mockImplementation(async (_e, entity) => entity);

    const res = await service.handleSafepayWebhook(
      '{"type":"payment.succeeded"}',
      {
        'x-sfpy-signature': 'valid-sig',
        'x-sfpy-event-id': 'evt-1',
        'x-sfpy-event-type': 'payment.succeeded',
      },
      {
        type: 'payment.succeeded',
        data: { tracker: { token: 'track_123' }, amount: 150000, currency: 'PKR' },
      },
    );

    expect(res).toEqual({ received: true, eventType: 'payment.succeeded' });
    expect(mockOrderGateway.emitPaymentConfirmed).toHaveBeenCalledWith({
      orderId: 'order-100',
      paymentId: 'pay-1',
      restaurantId: 'rest-1',
    });
  });

  it('processes payment.failed webhook without emitting confirmation', async () => {
    mockSafepayService.verifyWebhookSignature.mockReturnValue(true);
    mockPaymentRepo.findOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: 'pay-1',
        orderId: 10,
        amount: 1500,
        currency: 'PKR',
        status: PaymentStatus.PENDING,
        order: sampleOrder,
      });
    mockManager.findOne
      .mockResolvedValueOnce({
        id: 'pay-1',
        orderId: 10,
        status: PaymentStatus.PENDING,
      })
      .mockResolvedValueOnce({ ...sampleOrder });
    mockManager.save.mockImplementation(async (_e, entity) => entity);

    const res = await service.handleSafepayWebhook(
      '{"type":"payment.failed"}',
      {
        'x-sfpy-signature': 'valid-sig',
        'x-sfpy-event-id': 'evt-2',
        'x-sfpy-event-type': 'payment.failed',
      },
      {
        type: 'payment.failed',
        data: { tracker: { token: 'track_123' } },
      },
    );

    expect(res).toEqual({ received: true, eventType: 'payment.failed' });
    expect(mockOrderGateway.emitPaymentConfirmed).not.toHaveBeenCalled();
  });

  it('rejects invalid webhook signature', async () => {
    mockSafepayService.verifyWebhookSignature.mockReturnValue(false);
    await expect(
      service.handleSafepayWebhook('{}', { 'x-sfpy-signature': 'bad' }, {}),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('rejects webhook with amount mismatch', async () => {
    mockSafepayService.verifyWebhookSignature.mockReturnValue(true);
    mockPaymentRepo.findOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: 'pay-1',
        orderId: 10,
        amount: 1500,
        currency: 'PKR',
        status: PaymentStatus.PENDING,
        order: sampleOrder,
      });

    await expect(
      service.handleSafepayWebhook(
        '{}',
        { 'x-sfpy-signature': 'valid-sig', 'x-sfpy-event-id': 'evt-3' },
        { data: { tracker: { token: 'track_123' }, amount: 50000, currency: 'PKR' } },
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('ignores duplicate webhook events idempotently', async () => {
    mockSafepayService.verifyWebhookSignature.mockReturnValue(true);
    mockPaymentRepo.findOne.mockResolvedValueOnce({ id: 'pay-1', webhookEventId: 'evt-1' });

    const res = await service.handleSafepayWebhook(
      '{}',
      { 'x-sfpy-signature': 'valid-sig', 'x-sfpy-event-id': 'evt-1' },
      {},
    );

    expect(res).toEqual({ received: true, duplicate: true });
    expect(mockOrderGateway.emitPaymentConfirmed).not.toHaveBeenCalled();
  });

  it('returns payment status for authorized user', async () => {
    mockPaymentRepo.findOne.mockResolvedValue({
      id: 'pay-1',
      provider: 'safepay',
      method: 'card',
      amount: 1500,
      currency: 'PKR',
      status: PaymentStatus.PAID,
      paidAt: new Date('2026-01-01T00:00:00Z'),
      order: { ...sampleOrder, isPaid: true },
    });

    const res = await service.getPaymentStatus('pay-1', customerAuth);
    expect(res.status).toBe(PaymentStatus.PAID);
    expect(res.orderPaid).toBe(true);
  });
});
