import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { ReviewService } from './review.service';
import { Review } from './entities/review.schema';
import { MenuItem } from '../menu/entities/menu-item.entity';
import { Customer } from '../customer-auth/entities/customer.schema';

describe('ReviewService (Admin Moderation)', () => {
  let service: ReviewService;
  let reviewRepo: any;
  let itemRepo: any;
  let customerRepo: any;
  let qb: any;

  beforeEach(() => {
    qb = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
      getRawOne: jest.fn().mockResolvedValue({ avg: '4.5', count: '2' }),
    };

    reviewRepo = {
      findOne: jest.fn(),
      save: jest.fn((r) => Promise.resolve(r)),
      createQueryBuilder: jest.fn().mockReturnValue(qb),
    };

    itemRepo = {
      update: jest.fn().mockResolvedValue({ affected: 1 }),
    };

    customerRepo = {};

    service = new ReviewService(
      reviewRepo as Repository<Review>,
      itemRepo as Repository<MenuItem>,
      customerRepo as Repository<Customer>,
    );
  });

  it('lists reviews scoped to restaurantId', async () => {
    qb.getManyAndCount.mockResolvedValue([
      [
        {
          id: 'rev-1',
          restaurantId: 'rest-1',
          customerId: 'cust-1',
          menuItemId: 'item-1',
          rating: 5,
          comment: 'Great!',
          moderationStatus: 'VISIBLE',
          customer: { firstName: 'Jane', lastName: 'Doe', email: 'j@test.com' },
          menuItem: { name: 'Pho' },
        },
      ],
      1,
    ]);

    const res = await service.getRestaurantReviews('rest-1');
    expect(res.data).toHaveLength(1);
    expect(res.data[0].menuItemName).toBe('Pho');
    expect(res.pagination.total).toBe(1);
  });

  it('moderates a review and recalculates item popularity', async () => {
    reviewRepo.findOne.mockResolvedValue({
      id: 'rev-1',
      restaurantId: 'rest-1',
      menuItemId: 'item-1',
      moderationStatus: 'VISIBLE',
    });

    const updated = await service.moderateReview('rev-1', 'rest-1', {
      moderationStatus: 'HIDDEN',
      moderationNote: 'Inappropriate content',
    });

    expect(updated.moderationStatus).toBe('HIDDEN');
    expect(updated.moderationNote).toBe('Inappropriate content');
    expect(itemRepo.update).toHaveBeenCalled();
  });

  it('rejects invalid moderation status or cross-restaurant moderation', async () => {
    reviewRepo.findOne.mockResolvedValueOnce(null);
    await expect(
      service.moderateReview('rev-other', 'rest-1', {
        moderationStatus: 'HIDDEN',
      }),
    ).rejects.toThrow(NotFoundException);

    reviewRepo.findOne.mockResolvedValueOnce({
      id: 'rev-1',
      restaurantId: 'rest-1',
    });
    await expect(
      service.moderateReview('rev-1', 'rest-1', {
        moderationStatus: 'INVALID' as any,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('soft deletes a review scoped to restaurantId', async () => {
    reviewRepo.findOne.mockResolvedValue({
      id: 'rev-1',
      restaurantId: 'rest-1',
      menuItemId: 'item-1',
      isDeleted: false,
    });

    const res = await service.adminDeleteReview('rev-1', 'rest-1');
    expect(res).toEqual({ success: true, id: 'rev-1' });
    expect(reviewRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ isDeleted: true }),
    );
  });
});
