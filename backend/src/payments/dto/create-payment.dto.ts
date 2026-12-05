import { IsIn, IsNotEmpty, IsOptional, IsString, IsUrl } from 'class-validator';

export class CreatePaymentDto {
  @IsNotEmpty({ message: 'orderId is required' })
  @IsString()
  orderId: string;

  @IsOptional()
  @IsIn(['card', 'raast'], { message: 'method must be card or raast' })
  method?: 'card' | 'raast' = 'card';

  @IsOptional()
  @IsUrl({ require_tld: false }, { message: 'redirectUrl must be a valid URL' })
  redirectUrl?: string;

  @IsOptional()
  @IsUrl({ require_tld: false }, { message: 'cancelUrl must be a valid URL' })
  cancelUrl?: string;
}
