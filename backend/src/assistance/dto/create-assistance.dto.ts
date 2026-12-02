import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { AssistanceRequestType } from '../entities/assistance-request.entity';

export class CreateAssistanceDto {
  @IsString()
  tableId: string;

  @IsOptional()
  @IsString()
  tableNumber?: string;

  @IsOptional()
  @IsEnum(AssistanceRequestType)
  type?: AssistanceRequestType;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  message?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  guestName?: string;
}
