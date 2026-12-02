import {
    Controller,
    Post,
    Body,
    Get,
    Query,
    Req,
    HttpException,
    HttpStatus,
    Logger,
} from '@nestjs/common';
import express from 'express';
import { VNPayService } from './vnpay.service';
import { OrderService } from './order.service';
import { Order } from './entities/order.entity';

type VNPayQuery = Record<string, string>;

const VND_EXCHANGE_RATE = 25000;

@Controller('api/vnpay')
export class VNPayController {
    private readonly logger = new Logger(VNPayController.name);

    constructor(
        private readonly vnpayService: VNPayService,
        private readonly orderService: OrderService,
    ) { }

    private async resolveOrders(rawOrderIds: string[]): Promise<Order[]> {
        if (!Array.isArray(rawOrderIds) || rawOrderIds.length === 0) {
            throw new HttpException('orderIds must be a non-empty array', HttpStatus.BAD_REQUEST);
        }

        const orders: Order[] = [];
        for (const rawId of rawOrderIds) {
            const trimmed = String(rawId).trim();
            let order: Order | null = null;
            if (/^\d+$/.test(trimmed)) {
                order = await this.orderService.findById(Number(trimmed)).catch(() => null);
            }
            if (!order) {
                order = await this.orderService.findByOrderId(trimmed).catch(() => null);
            }
            if (!order) {
                throw new HttpException(`Order not found: ${trimmed}`, HttpStatus.NOT_FOUND);
            }
            orders.push(order);
        }

        const restaurantIds = new Set(orders.map((o) => o.restaurantId).filter(Boolean));
        if (restaurantIds.size > 1) {
            throw new HttpException(
                'All orders in a single payment must belong to the same restaurant',
                HttpStatus.BAD_REQUEST,
            );
        }

        return orders;
    }

    private parseTxnRefOrderIds(txnRef: string): number[] {
        const idsPart = txnRef.split('z')[0];
        let rawIds: string[];
        if (idsPart.startsWith('m')) {
            rawIds = [idsPart.substring(1)];
        } else {
            rawIds = idsPart.includes('n') ? idsPart.split('n') : idsPart.split('_');
        }
        return rawIds.map((s) => parseInt(s, 10)).filter((n) => !isNaN(n));
    }

    private calculateTotalVnd(orders: Order[]): number {
        const totalUsd = orders.reduce((sum, o) => sum + Number(o.total || 0), 0);
        return Math.round(totalUsd * VND_EXCHANGE_RATE);
    }

    @Post('create-payment')
    async createPayment(
        @Body()
        body: {
            orderIds: string[];
            totalAmount: number;
            returnUrl: string;
        },
        @Req() req: express.Request,
    ) {
        try {
            this.logger.log(`Creating payment request for ${body.orderIds?.length || 0} order(s)`);
            const orders = await this.resolveOrders(body.orderIds);
            const numericIds = orders.map((o) => String(o.id));
            const expectedVnd = this.calculateTotalVnd(orders);
            const amountToCharge = expectedVnd > 0 ? expectedVnd : Math.round(body.totalAmount);

            // 1. Clean TxnRef: Must be unique for every request even for the same order
            const baseIds = numericIds.join('n');
            const uniqueSuffix = 'z' + Date.now().toString().slice(-4);

            let txnRef = baseIds + uniqueSuffix;
            if (txnRef.length > 24) {
                txnRef = 'm' + numericIds[0] + uniqueSuffix;
            }

            // 2. Normalize IP Address: Must be IPv4 format
            let ipAddr =
                (req.headers['x-forwarded-for'] as string) ||
                req.ip ||
                '13.160.92.202';

            if (ipAddr.includes('::ffff:')) {
                ipAddr = ipAddr.split('::ffff:')[1];
            } else if (ipAddr === '::1') {
                ipAddr = '127.0.0.1';
            }

            this.logger.log(`Client IP: ${ipAddr}, Generated TxnRef: ${txnRef}, Amount VND: ${amountToCharge}`);

            const paymentUrl = this.vnpayService.createPaymentUrl({
                amount: amountToCharge,
                orderId: txnRef,
                ipAddr,
                returnUrl: body.returnUrl,
            });

            return {
                success: true,
                paymentUrl,
            };
        } catch (error) {
            if (error instanceof HttpException) {
                throw error;
            }
            throw new HttpException(
                {
                    success: false,
                    message: 'Failed to create VNPay payment URL',
                    error: (error as Error).message,
                },
                HttpStatus.INTERNAL_SERVER_ERROR,
            );
        }
    }

    @Get('vnpay-return')
    async vnpayReturn(@Query() query: VNPayQuery) {
        try {
            this.logger.debug('Received VNPay return query');
            const verify = this.vnpayService.verifyReturnUrl(query);

            if (!verify.isVerified) {
                this.logger.error('VNPay return signature verification failed');
                return {
                    success: false,
                    message: 'Data integrity verification failed (Invalid Signature)',
                };
            }

            if (!verify.isSuccess) {
                return {
                    success: false,
                    message: `Payment failed or cancelled (Code: ${verify.vnp_ResponseCode})`,
                };
            }

            const orderIds = this.parseTxnRefOrderIds(verify.vnp_TxnRef);
            const orders: Order[] = [];
            for (const id of orderIds) {
                const order = await this.orderService.findById(id).catch(() => null);
                if (!order) {
                    return {
                        success: false,
                        message: `Order #${id} not found`,
                    };
                }
                orders.push(order);
            }

            const expectedVnd = this.calculateTotalVnd(orders);
            const paidVnd = Number(verify.vnp_Amount) / 100;
            if (expectedVnd > 0 && Math.abs(paidVnd - expectedVnd) > 100) {
                this.logger.error(`VNPay return amount mismatch: paid=${paidVnd}, expected=${expectedVnd}`);
                return {
                    success: false,
                    message: 'Payment amount mismatch',
                };
            }

            for (const order of orders) {
                if (!order.isPaid) {
                    this.logger.log(`Marking order #${order.id} as paid via ReturnURL`);
                    await this.orderService.markAsPaid(order.id);
                }
            }

            return {
                success: true,
                message: 'Payment verified and orders updated',
                orderIds: orders.map((o) => String(o.id)),
                customOrderIds: orders.map((o) => o.orderId).filter(Boolean),
            };
        } catch (error) {
            this.logger.error(
                `Error in VNPay return handler: ${(error as Error).message}`,
                (error as Error).stack,
            );
            return {
                success: false,
                message: 'Error processing VNPay return',
                error: (error as Error).message,
            };
        }
    }

    /**
     * VNPay IPN (Instant Payment Notification)
     * Validates signature, order existence, restaurant consistency, idempotency, and amount.
     */
    @Get('vnpay-ipn')
    async vnpayIpn(@Query() query: VNPayQuery) {
        try {
            this.logger.debug('Received VNPay IPN');
            const verify = this.vnpayService.verifyReturnUrl(query);

            if (!verify.isVerified) {
                this.logger.error('VNPay IPN invalid signature');
                return { RspCode: '97', Message: 'Invalid signature' };
            }

            const orderIds = this.parseTxnRefOrderIds(verify.vnp_TxnRef);
            if (orderIds.length === 0) {
                return { RspCode: '01', Message: 'Order not found' };
            }

            const orders: Order[] = [];
            for (const id of orderIds) {
                const order = await this.orderService.findById(id).catch(() => null);
                if (!order) {
                    return { RspCode: '01', Message: 'Order not found' };
                }
                orders.push(order);
            }

            const restaurantIds = new Set(orders.map((o) => o.restaurantId).filter(Boolean));
            if (restaurantIds.size > 1) {
                return { RspCode: '01', Message: 'Order restaurant mismatch' };
            }

            const expectedVnd = this.calculateTotalVnd(orders);
            const paidVnd = Number(verify.vnp_Amount) / 100;
            if (expectedVnd > 0 && Math.abs(paidVnd - expectedVnd) > 100) {
                this.logger.error(`VNPay IPN amount mismatch: paid=${paidVnd}, expected=${expectedVnd}`);
                return { RspCode: '04', Message: 'Invalid amount' };
            }

            if (orders.every((o) => o.isPaid)) {
                return { RspCode: '02', Message: 'Order already confirmed' };
            }

            if (verify.vnp_ResponseCode === '00') {
                for (const order of orders) {
                    if (!order.isPaid) {
                        this.logger.log(`VNPay IPN success - updating order #${order.id}`);
                        await this.orderService.markAsPaid(order.id);
                    }
                }
                return { RspCode: '00', Message: 'Success' };
            } else {
                this.logger.warn(`VNPay IPN payment failed for ${verify.vnp_TxnRef}. Code: ${verify.vnp_ResponseCode}`);
                return { RspCode: '00', Message: 'Confirm Success (Payment failed status recorded)' };
            }
        } catch (error) {
            this.logger.error(
                `VNPay IPN error: ${(error as Error).message}`,
                (error as Error).stack,
            );
            return { RspCode: '99', Message: 'Unknown error: ' + (error as Error).message };
        }
    }
}
