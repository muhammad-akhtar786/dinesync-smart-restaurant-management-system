import { ConfigService } from '@nestjs/config';
import jwt from 'jsonwebtoken';
import { QrService } from './qr.service';

describe('QrService', () => {
  const secret = 'test-qr-secret';
  let service: QrService;

  beforeEach(() => {
    const config = {
      get: jest.fn((key: string) => {
        if (key === 'JWT_SECRET') return secret;
        if (key === 'QR_TOKEN_EXPIRES_IN') return '1h';
        return undefined;
      }),
    };
    service = new QrService(config as unknown as ConfigService);
  });

  it('creates expiring tokens bound to a table and restaurant', () => {
    const token = service.generateToken('table-1', 'restaurant-1');

    expect(service.verifyToken(token)).toEqual(
      expect.objectContaining({
        tableId: 'table-1',
        restaurantId: 'restaurant-1',
      }),
    );
  });

  it('rejects expired tokens and signed tokens without an expiry', () => {
    const tokenPayload = {
      tableId: 'table-1',
      restaurantId: 'restaurant-1',
      timestamp: new Date().toISOString(),
    };
    const expiredToken = jwt.sign(tokenPayload, secret, {
      issuer: 'smart-restaurant',
      subject: 'table-qr-code',
      expiresIn: -1,
    });
    const noExpiryToken = jwt.sign(tokenPayload, secret, {
      issuer: 'smart-restaurant',
      subject: 'table-qr-code',
    });

    expect(service.verifyToken(expiredToken)).toBeNull();
    expect(service.verifyToken(noExpiryToken)).toBeNull();
  });
});
