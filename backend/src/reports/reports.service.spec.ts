import { BadRequestException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { Order } from '../order/entities/order.entity';
import { ReportsService } from './reports.service';

describe('ReportsService', () => {
  let service: ReportsService;
  let orderRepository: jest.Mocked<Pick<Repository<Order>, 'find'>>;

  beforeEach(() => {
    orderRepository = {
      find: jest.fn().mockResolvedValue([]),
    };
    service = new ReportsService(
      orderRepository as unknown as Repository<Order>,
    );
  });

  it('scopes revenue and top-item queries to the requested restaurant', async () => {
    await service.getRevenueReport('restaurant-1', 'daily');
    await service.getTopMenuItems('restaurant-1', 'daily');

    for (const [options] of orderRepository.find.mock.calls) {
      expect(options.where).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ restaurantId: 'restaurant-1' }),
        ]),
      );
    }
  });

  it('scopes peak-hour and summary queries to the requested restaurant', async () => {
    await service.getPeakHours('restaurant-2');
    await service.getReportStats('restaurant-2', 'weekly');

    expect(orderRepository.find).toHaveBeenCalledTimes(3);
    for (const [options] of orderRepository.find.mock.calls) {
      const where = options.where;
      if (Array.isArray(where)) {
        expect(where).toEqual(
          expect.arrayContaining([
            expect.objectContaining({ restaurantId: 'restaurant-2' }),
          ]),
        );
      } else {
        expect(where).toEqual(
          expect.objectContaining({ restaurantId: 'restaurant-2' }),
        );
      }
    }
  });

  it('rejects report queries when restaurantId is missing', async () => {
    await expect(service.getRevenueReport('', 'daily')).rejects.toThrow(
      BadRequestException,
    );
    await expect(service.getTopMenuItems('', 'daily')).rejects.toThrow(
      BadRequestException,
    );
    await expect(service.getPeakHours('')).rejects.toThrow(BadRequestException);
    await expect(service.getReportStats('', 'daily')).rejects.toThrow(
      BadRequestException,
    );
  });
});
