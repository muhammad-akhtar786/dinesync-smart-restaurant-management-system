import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Review } from './entities/review.schema';
import { MenuItem } from '../menu/entities/menu-item.entity';
import { Customer } from '../customer-auth/entities/customer.schema';
import { Order, OrderStatus } from '../order/entities/order.entity';
import { CreateReviewDto } from './dto/create-review.dto';

@Injectable()
export class ReviewService {
  constructor(
    @InjectRepository(Review)
    private readonly reviewRepo: Repository<Review>,
    @InjectRepository(MenuItem)
    private readonly itemRepo: Repository<MenuItem>,
    @InjectRepository(Customer)
    private readonly customerRepo: Repository<Customer>,
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
  ) {}

  async create(customerId: string, dto: CreateReviewDto) {
    // Verify the customer exists
    const customer = await this.customerRepo.findOne({
      where: { id: customerId },
    });

    if (!customer) {
      throw new BadRequestException('Customer not found');
    }

    // Verify the menu item exists
    const menuItem = await this.itemRepo.findOne({
      where: {
        id: dto.menuItemId,
        isDeleted: false,
      },
    });

    if (!menuItem) {
      throw new BadRequestException('Menu item not found');
    }

    const restaurantId = menuItem.restaurantId;

    // Verify customer has purchased and received this item
    const customerOrders = await this.orderRepo.find({
      where: {
        customer_id: customerId,
        isDeleted: false,
      },
    });
    const hasPurchasedItem = customerOrders.some(
      (order) =>
        (order.status === OrderStatus.SERVED ||
          order.status === OrderStatus.COMPLETED ||
          order.isPaid) &&
        Array.isArray(order.items) &&
        order.items.some(
          (item) =>
            item.menuItemId === dto.menuItemId || item.id === dto.menuItemId,
        ),
    );
    if (!hasPurchasedItem) {
      throw new ForbiddenException(
        'You can only review items you have ordered and received',
      );
    }

    // Check if customer already reviewed this item
    const existingReview = await this.reviewRepo.findOne({
      where: {
        customerId,
        menuItemId: dto.menuItemId,
        isDeleted: false,
      },
    });

    if (existingReview) {
      throw new BadRequestException('You have already reviewed this item');
    }

    const review = this.reviewRepo.create({
      ...dto,
      restaurantId,
      customerId,
    });

    const savedReview = await this.reviewRepo.save(review);

    // Update popularity score after creating review
    await this.updatePopularityScore(dto.menuItemId, restaurantId);

    // Load the customer relation for the response
    const reviewWithCustomer = await this.reviewRepo.findOne({
      where: { id: savedReview.id },
      relations: ['customer'],
    });

    const customerData = reviewWithCustomer?.customer as
      | (Customer & { firstName?: string; lastName?: string })
      | undefined;
    const customerName =
      `${customerData?.firstName || ''} ${customerData?.lastName || ''}`.trim() ||
      customerData?.email ||
      'Anonymous';

    return {
      id: reviewWithCustomer.id,
      customerId: reviewWithCustomer.customerId,
      customerName,
      menuItemId: reviewWithCustomer.menuItemId,
      orderId: reviewWithCustomer.orderId,
      rating: reviewWithCustomer.rating,
      comment: reviewWithCustomer.comment,
      createdAt: reviewWithCustomer.createdAt,
    };
  }

  async getItemReviews(
    menuItemId: string,
    restaurantId: string,
    filters?: {
      page?: number;
      limit?: number;
    },
  ) {
    const queryBuilder = this.reviewRepo
      .createQueryBuilder('review')
      .leftJoinAndSelect('review.customer', 'customer')
      .where('review.menuItemId = :menuItemId', { menuItemId })
      .andWhere('review.restaurantId = :restaurantId', { restaurantId })
      .andWhere('review.isDeleted = :isDeleted', { isDeleted: false })
      .andWhere('review.moderationStatus != :hiddenStatus', {
        hiddenStatus: 'HIDDEN',
      })
      .orderBy('review.createdAt', 'DESC');

    // Apply pagination
    const page = filters?.page || 1;
    const limit = filters?.limit || 10;
    const offset = (page - 1) * limit;

    queryBuilder.skip(offset).take(limit);

    // Get total count
    const totalQuery = this.reviewRepo
      .createQueryBuilder('review')
      .where('review.menuItemId = :menuItemId', { menuItemId })
      .andWhere('review.restaurantId = :restaurantId', { restaurantId })
      .andWhere('review.isDeleted = :isDeleted', { isDeleted: false });

    const [reviews, total] = await Promise.all([
      queryBuilder.getMany(),
      totalQuery.getCount(),
    ]);

    const formattedReviews = reviews.map((review) => {
      const reviewCustomer = review.customer as
        | (Customer & { firstName?: string; lastName?: string })
        | undefined;
      const customerName =
        `${reviewCustomer?.firstName || ''} ${reviewCustomer?.lastName || ''}`.trim() ||
        reviewCustomer?.email ||
        'Anonymous';

      return {
        id: review.id,
        customerId: review.customerId,
        customerName,
        menuItemId: review.menuItemId,
        orderId: review.orderId,
        rating: review.rating,
        comment: review.comment,
        createdAt: review.createdAt,
      };
    });

    return {
      reviews: formattedReviews,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getAverageRating(menuItemId: string, restaurantId: string) {
    const result = (await this.reviewRepo
      .createQueryBuilder('review')
      .select('AVG(review.rating)', 'averageRating')
      .addSelect('COUNT(review.id)', 'totalReviews')
      .where('review.menuItemId = :menuItemId', { menuItemId })
      .andWhere('review.restaurantId = :restaurantId', { restaurantId })
      .andWhere('review.isDeleted = :isDeleted', { isDeleted: false })
      .getRawOne()) as { averageRating?: string; totalReviews?: string };

    return {
      averageRating: result?.averageRating
        ? parseFloat(result.averageRating)
        : 0,
      totalReviews: result?.totalReviews ? parseInt(result.totalReviews) : 0,
    };
  }

  async updatePopularityScore(menuItemId: string, restaurantId: string) {
    const { averageRating } = await this.getAverageRating(
      menuItemId,
      restaurantId,
    );

    // Update popularity score to be the average rating (multiplied by 10 for integer storage)
    const popularityScore = Math.round(averageRating * 10);

    await this.itemRepo.update(
      { id: menuItemId, restaurantId },
      { popularityScore },
    );
  }

  async updateAllPopularityScores() {
    // Get all menu items that have reviews
    const menuItemsWithReviews = await this.reviewRepo
      .createQueryBuilder('review')
      .select('review.menuItemId', 'menuItemId')
      .addSelect('review.restaurantId', 'restaurantId')
      .where('review.isDeleted = :isDeleted', { isDeleted: false })
      .groupBy('review.menuItemId')
      .addGroupBy('review.restaurantId')
      .distinct(true)
      .getRawMany();

    for (const item of menuItemsWithReviews) {
      await this.updatePopularityScore(item.menuItemId, item.restaurantId);
    }

    return { updated: menuItemsWithReviews.length };
  }

  async deleteReview(reviewId: string, customerId: string) {
    const review = await this.reviewRepo.findOne({
      where: { id: reviewId, customerId, isDeleted: false },
    });

    if (!review) {
      throw new NotFoundException('Review not found');
    }

    review.isDeleted = true;
    const deletedReview = await this.reviewRepo.save(review);

    // Update popularity score after deleting review
    await this.updatePopularityScore(
      deletedReview.menuItemId,
      deletedReview.restaurantId,
    );

    return deletedReview;
  }

  async updateReview(
    reviewId: string,
    customerId: string,
    updates: { rating?: number; comment?: string },
  ) {
    const review = await this.reviewRepo.findOne({
      where: { id: reviewId, customerId, isDeleted: false },
      relations: ['customer'],
    });

    if (!review) {
      throw new NotFoundException('Review not found');
    }

    if (updates.rating !== undefined) {
      if (updates.rating < 1 || updates.rating > 5) {
        throw new BadRequestException('Rating must be between 1 and 5');
      }
      review.rating = updates.rating;
    }

    if (updates.comment !== undefined) {
      review.comment = updates.comment;
    }

    const updatedReview = await this.reviewRepo.save(review);

    // Update popularity score after updating review
    await this.updatePopularityScore(
      updatedReview.menuItemId,
      updatedReview.restaurantId,
    );

    const customerData = review.customer as
      | (Customer & { firstName?: string; lastName?: string })
      | undefined;
    const customerName =
      `${customerData?.firstName || ''} ${customerData?.lastName || ''}`.trim() ||
      customerData?.email ||
      'Anonymous';

    return {
      id: updatedReview.id,
      customerId: updatedReview.customerId,
      customerName,
      menuItemId: updatedReview.menuItemId,
      orderId: updatedReview.orderId,
      rating: updatedReview.rating,
      comment: updatedReview.comment,
      createdAt: updatedReview.createdAt,
      updatedAt: updatedReview.updatedAt,
    };
  }

  async getRestaurantReviews(
    restaurantId: string,
    filters?: {
      page?: number;
      limit?: number;
      moderationStatus?: 'VISIBLE' | 'HIDDEN' | 'FLAGGED';
      rating?: number;
    },
  ) {
    if (!restaurantId) {
      throw new BadRequestException('Restaurant context is required');
    }

    const page = filters?.page && filters.page > 0 ? filters.page : 1;
    const limit = filters?.limit && filters.limit > 0 ? filters.limit : 20;
    const offset = (page - 1) * limit;

    const qb = this.reviewRepo
      .createQueryBuilder('review')
      .leftJoinAndSelect('review.customer', 'customer')
      .leftJoinAndSelect('review.menuItem', 'menuItem')
      .where('review.restaurantId = :restaurantId', { restaurantId })
      .andWhere('review.isDeleted = :isDeleted', { isDeleted: false })
      .orderBy('review.createdAt', 'DESC');

    if (filters?.moderationStatus) {
      qb.andWhere('review.moderationStatus = :moderationStatus', {
        moderationStatus: filters.moderationStatus,
      });
    }

    if (filters?.rating) {
      qb.andWhere('review.rating = :rating', { rating: filters.rating });
    }

    const [reviews, total] = await qb.skip(offset).take(limit).getManyAndCount();

    return {
      data: reviews.map((review) => {
        const customerData = review.customer as
          | (Customer & { firstName?: string; lastName?: string })
          | undefined;
        const customerName =
          `${customerData?.firstName || ''} ${customerData?.lastName || ''}`.trim() ||
          customerData?.email ||
          'Anonymous';
        return {
          id: review.id,
          restaurantId: review.restaurantId,
          customerId: review.customerId,
          customerName,
          customerEmail: customerData?.email,
          menuItemId: review.menuItemId,
          menuItemName: review.menuItem?.name || 'Menu Item',
          orderId: review.orderId,
          rating: review.rating,
          comment: review.comment,
          moderationStatus: review.moderationStatus || 'VISIBLE',
          moderationNote: review.moderationNote ?? null,
          createdAt: review.createdAt,
          updatedAt: review.updatedAt,
        };
      }),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async moderateReview(
    reviewId: string,
    restaurantId: string,
    updates: {
      moderationStatus?: 'VISIBLE' | 'HIDDEN' | 'FLAGGED';
      moderationNote?: string;
    },
  ) {
    if (!restaurantId) {
      throw new BadRequestException('Restaurant context is required');
    }

    const review = await this.reviewRepo.findOne({
      where: { id: reviewId, restaurantId, isDeleted: false },
    });

    if (!review) {
      throw new NotFoundException('Review not found');
    }

    if (updates.moderationStatus) {
      const allowed = ['VISIBLE', 'HIDDEN', 'FLAGGED'];
      if (!allowed.includes(updates.moderationStatus)) {
        throw new BadRequestException('Invalid moderation status');
      }
      review.moderationStatus = updates.moderationStatus;
    }

    if (updates.moderationNote !== undefined) {
      review.moderationNote = updates.moderationNote;
    }

    const saved = await this.reviewRepo.save(review);
    await this.updatePopularityScore(saved.menuItemId, saved.restaurantId);
    return saved;
  }

  async adminDeleteReview(reviewId: string, restaurantId: string) {
    if (!restaurantId) {
      throw new BadRequestException('Restaurant context is required');
    }

    const review = await this.reviewRepo.findOne({
      where: { id: reviewId, restaurantId, isDeleted: false },
    });

    if (!review) {
      throw new NotFoundException('Review not found');
    }

    review.isDeleted = true;
    const saved = await this.reviewRepo.save(review);
    await this.updatePopularityScore(saved.menuItemId, saved.restaurantId);
    return { success: true, id: saved.id };
  }
}

