import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import { EmailService } from './email.service';

jest.mock('nodemailer', () => ({
  createTransport: jest.fn(),
}));

describe('EmailService', () => {
  const mockCreateTransport = nodemailer.createTransport as jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should use development fallback without creating SMTP transporter when Gmail credentials are missing', async () => {
    const configService = {
      get: jest.fn((key: string) => {
        if (key === 'ADMIN_FRONTEND_URL') return 'https://admin.dinesync.test';
        return undefined;
      }),
    } as unknown as ConfigService;

    const service = new EmailService(configService);
    const result = await service.sendAdminVerificationEmail(
      'admin@restaurant.com',
      'Admin User',
      'secret-token-123',
    );

    expect(result).toBe(false);
    expect(mockCreateTransport).not.toHaveBeenCalled();
  });

  it('should send admin verification email with ADMIN_FRONTEND_URL when credentials are configured', async () => {
    const mockSendMail = jest.fn().mockResolvedValue({ messageId: 'msg-1' });
    mockCreateTransport.mockReturnValue({ sendMail: mockSendMail });

    const configService = {
      get: jest.fn((key: string) => {
        const env: Record<string, string> = {
          GMAIL_USER: 'mailer@dinesync.test',
          GMAIL_APP_PASSWORD: 'app-password',
          ADMIN_FRONTEND_URL: 'https://admin.dinesync.test',
        };
        return env[key];
      }),
    } as unknown as ConfigService;

    const service = new EmailService(configService);
    const result = await service.sendAdminVerificationEmail(
      'admin@restaurant.com',
      'Admin User',
      'secret-token-123',
    );

    expect(result).toBe(true);
    expect(mockCreateTransport).toHaveBeenCalledTimes(1);
    expect(mockSendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'admin@restaurant.com',
        text: expect.stringContaining(
          'https://admin.dinesync.test/verify-email?token=secret-token-123',
        ),
      }),
    );
  });

  it('should handle SMTP failure gracefully and return false', async () => {
    const mockSendMail = jest
      .fn()
      .mockRejectedValue(new Error('SMTP connection failed'));
    mockCreateTransport.mockReturnValue({ sendMail: mockSendMail });

    const configService = {
      get: jest.fn((key: string) => {
        const env: Record<string, string> = {
          GMAIL_USER: 'mailer@dinesync.test',
          GMAIL_APP_PASSWORD: 'app-password',
          ADMIN_FRONTEND_URL: 'https://admin.dinesync.test',
        };
        return env[key];
      }),
    } as unknown as ConfigService;

    const service = new EmailService(configService);
    const result = await service.sendAdminVerificationEmail(
      'admin@restaurant.com',
      'Admin User',
      'secret-token-123',
    );

    expect(result).toBe(false);
    expect(mockSendMail).toHaveBeenCalledTimes(1);
  });
});
