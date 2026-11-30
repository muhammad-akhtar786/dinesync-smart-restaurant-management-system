import {
  IsEmail,
  IsString,
  MaxLength,
  MinLength,
  Validate,
} from 'class-validator';
import { IsPasswordComplexConstraint } from '../../common/password-complexity.validator';

export class RestaurantSignupDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(8, { message: 'Password must be at least 8 characters long' })
  @MaxLength(50, { message: 'Password must be less than 50 characters' })
  @Validate(IsPasswordComplexConstraint)
  password: string;

  @IsString()
  @MinLength(2, { message: 'Restaurant name must be at least 2 characters long' })
  @MaxLength(255, { message: 'Restaurant name must be less than 255 characters' })
  restaurantName: string;
}
