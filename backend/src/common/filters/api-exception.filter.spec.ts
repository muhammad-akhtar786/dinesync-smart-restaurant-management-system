import {
  ArgumentsHost,
  BadRequestException,
  InternalServerErrorException,
} from '@nestjs/common';
import { ApiExceptionFilter } from './api-exception.filter';

describe('ApiExceptionFilter', () => {
  let filter: ApiExceptionFilter;
  let response: {
    status: jest.Mock;
    json: jest.Mock;
  };

  const createHost = () => {
    response = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };
    const request = { url: '/api/reports/revenue' };
    const httpContext = {
      getResponse: jest.fn().mockReturnValue(response),
      getRequest: jest.fn().mockReturnValue(request),
    };
    return {
      switchToHttp: jest.fn().mockReturnValue(httpContext),
    } as unknown as ArgumentsHost;
  };

  beforeEach(() => {
    filter = new ApiExceptionFilter();
  });

  it('returns a consistent error response without nested internal details', () => {
    const host = createHost();
    const exception = new BadRequestException({
      message: 'Invalid report range',
      error: 'database password',
      details: 'sensitive stack trace',
    });

    filter.catch(exception, host);

    expect(response.status).toHaveBeenCalledWith(400);
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        statusCode: 400,
        error: 'BAD_REQUEST',
        message: 'Invalid report range',
        path: '/api/reports/revenue',
      }),
    );
    const body = response.json.mock.calls[0][0] as Record<string, unknown>;
    expect(body).not.toHaveProperty('details');
    expect(JSON.stringify(body)).not.toContain('database password');
    expect(JSON.stringify(body)).not.toContain('sensitive stack trace');
  });

  it('hides internal exception messages from server errors', () => {
    const host = createHost();
    filter.catch(
      new InternalServerErrorException('database password'),
      host,
    );

    expect(response.status).toHaveBeenCalledWith(500);
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        statusCode: 500,
        error: 'INTERNAL_SERVER_ERROR',
        message: 'Internal server error',
      }),
    );
    expect(JSON.stringify(response.json.mock.calls[0][0])).not.toContain(
      'database password',
    );
  });
});
