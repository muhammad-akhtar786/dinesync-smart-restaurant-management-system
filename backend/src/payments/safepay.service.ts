import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const Safepay = require('@sfpy/node-core');

export interface SafepayTrackerResult {
  trackerToken: string;
  authToken: string;
  checkoutUrl: string;
}

export interface SafepayCapabilities {
  provider: 'safepay';
  environment: string;
  card: boolean;
  raast: boolean;
  raastReason?: string;
}

@Injectable()
export class SafepayService {
  private readonly logger = new Logger(SafepayService.name);
  private readonly apiKey: string;
  private readonly secretKey: string;
  private readonly webhookSecret: string;
  private readonly environment: 'sandbox' | 'production';
  private readonly host: string;
  private readonly raastEnabled: boolean;
  private readonly client: any;

  constructor(private readonly configService: ConfigService) {
    this.apiKey = this.configService.get<string>('SAFEPAY_API_KEY') || '';
    this.secretKey = this.configService.get<string>('SAFEPAY_SECRET_KEY') || '';
    this.webhookSecret = this.configService.get<string>('SAFEPAY_WEBHOOK_SECRET') || '';
    const env = this.configService.get<string>('SAFEPAY_ENV') || 'sandbox';
    this.environment = env === 'production' ? 'production' : 'sandbox';
    this.host =
      this.environment === 'production'
        ? 'https://api.getsafepay.com'
        : 'https://sandbox.api.getsafepay.com';
    this.raastEnabled =
      this.configService.get<string>('SAFEPAY_RAAST_ENABLED') === 'true';

    if (this.secretKey) {
      this.client = Safepay(this.secretKey, {
        authType: 'secret',
        host: this.host,
      });
    } else {
      this.logger.warn('SAFEPAY_SECRET_KEY is not configured');
    }
  }

  getCapabilities(): SafepayCapabilities {
    return {
      provider: 'safepay',
      environment: this.environment,
      card: true,
      raast: this.raastEnabled,
      ...(this.raastEnabled
        ? {}
        : {
            raastReason:
              'Raast Dynamic QR requires merchant aggregator activation in Safepay.',
          }),
    };
  }

  async createCheckoutSession(params: {
    amount: number;
    currency: string;
    orderId: string;
    redirectUrl: string;
    cancelUrl: string;
  }): Promise<SafepayTrackerResult> {
    if (!this.client || !this.apiKey) {
      throw new Error('Safepay credentials are not configured');
    }

    const sessionResponse = await this.client.payments.session.create({
      merchant_api_key: this.apiKey,
      intent: 'CYBERSOURCE',
      mode: 'payment',
      currency: params.currency,
      amount: Math.round(params.amount * 100),
    });

    const trackerToken: string | undefined =
      sessionResponse?.data?.tracker?.token || sessionResponse?.data?.token;
    const authToken: string | undefined =
      sessionResponse?.data?.tbt || sessionResponse?.data?.auth_token || '';

    if (!trackerToken) {
      throw new Error('Safepay did not return a tracker token');
    }

    const checkoutUrl: string = this.client.checkouts.payment.create({
      tracker: trackerToken,
      tbt: authToken,
      environment: this.environment,
      source: 'hosted',
      redirect_url: params.redirectUrl,
      cancel_url: params.cancelUrl,
    });

    return {
      trackerToken,
      authToken,
      checkoutUrl,
    };
  }

  verifyWebhookSignature(
    rawBody: string,
    signatureHeader: string,
    timestampHeader?: string,
  ): boolean {
    if (!this.webhookSecret || !signatureHeader || !rawBody) {
      return false;
    }

    const signedPayload = timestampHeader
      ? `${timestampHeader}.${rawBody}`
      : rawBody;

    const expectedHex = crypto
      .createHmac('sha256', this.webhookSecret)
      .update(signedPayload, 'utf8')
      .digest('hex');

    const providedBuf = Buffer.from(signatureHeader.trim(), 'utf8');
    const expectedBuf = Buffer.from(expectedHex, 'utf8');

    if (providedBuf.length !== expectedBuf.length) {
      return false;
    }

    return crypto.timingSafeEqual(providedBuf, expectedBuf);
  }
}
