import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ReviewService } from './review.service';
import { CustomerJwtAuthGuard } from '../customer-auth/guards/customer-jwt-auth.guard';
import { AdminGuard } from '../admin-auth/guards/admin.guard';
import { CurrentUser } from '../customer-auth/decorators/current-user.decorator';
import type { AuthUser } from '../customer-auth/interfaces/auth-user.interface';
import { CreateReviewDto } from './dto/create-review.dto';

@Controller('api/reviews')
export class ReviewController {
  constructor(private readonly service: ReviewService) {}

  @UseGuards(AdminGuard)
  @Get('admin')
  getAdminReviews(
    @CurrentUser() user: AuthUser,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('status') moderationStatus?: 'VISIBLE' | 'HIDDEN' | 'FLAGGED',
    @Query('rating') rating?: string,
  ) {
    return this.service.getRestaurantReviews(user.restaurantId, {
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 20,
      moderationStatus,
      rating: rating ? parseInt(rating, 10) : undefined,
    });
  }

  @UseGuards(AdminGuard)
  @Patch('admin/:id/moderate')
  moderateReview(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Body()
    dto: {
      moderationStatus?: 'VISIBLE' | 'HIDDEN' | 'FLAGGED';
      moderationNote?: string;
    },
  ) {
    return this.service.moderateReview(id, user.restaurantId, dto);
  }

  @UseGuards(AdminGuard)
  @Delete('admin/:id')
  adminDeleteReview(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.adminDeleteReview(id, user.restaurantId);
  }

  @Get('item/:menuItemId')
  getItemReviews(
    @Param('menuItemId') menuItemId: string,
    @Query('restaurantId') restaurantId: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.service.getItemReviews(menuItemId, restaurantId, {
      page: page ? parseInt(page) : 1,
      limit: limit ? parseInt(limit) : 10,
    });
  }

  @Get('item/:menuItemId/rating')
  getAverageRating(
    @Param('menuItemId') menuItemId: string,
    @Query('restaurantId') restaurantId: string,
  ) {
    return this.service.getAverageRating(menuItemId, restaurantId);
  }

  @UseGuards(CustomerJwtAuthGuard)
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateReviewDto) {
    return this.service.create(user.userId, dto);
  }

  @UseGuards(CustomerJwtAuthGuard)
  @Patch(':id')
  update(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: { rating?: number; comment?: string },
  ) {
    return this.service.updateReview(id, user.userId, dto);
  }

  @UseGuards(CustomerJwtAuthGuard)
  @Delete(':id')
  delete(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.deleteReview(id, user.userId);
  }

  @Post('update-popularity-scores')
  updateAllPopularityScores() {
    return this.service.updateAllPopularityScores();
  }
}

