import {
  IsString,
  IsUUID,
  IsIn,
  IsNumber,
  Max,
  Min,
  MaxLength,
  IsOptional,
  IsEmail,
  IsBoolean,
  Equals,
  Matches,
} from 'class-validator';
import { PolicyAcceptedTransform } from '../../common/policy-accepted.transform';

export class CreateRequestDto {
  @IsOptional()
  @IsUUID('4')
  idempotencyKey?: string;

  @IsOptional()
  @IsIn(['Звонок', 'Email', 'WhatsApp', 'Telegram', 'MAX'])
  preferredContact?: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  @Max(10000000)
  quantity?: number;

  @IsOptional()
  @IsIn(['м', 'т', 'шт.'])
  quantityUnit?: string;

  @IsOptional()
  @MaxLength(512)
  @Matches(/^\/(?!\/)[^?#\s]*$/)
  sourcePage?: string;

  @IsOptional()
  @MaxLength(160)
  sourceForm?: string;

  @IsOptional()
  @Matches(/^\d{1,32}$/)
  metrikaClientId?: string;

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\+7 \(\d{3}\) \d{3}-\d{2}-\d{2}$/, {
    message: 'Телефон должен быть в формате +7 (XXX) XXX-XX-XX',
  })
  phone?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  comment?: string;

  @PolicyAcceptedTransform()
  @IsBoolean()
  @Equals(true, {
    message: 'Необходимо согласие с политикой конфиденциальности',
  })
  policyAccepted!: boolean;

  @IsOptional()
  @IsString()
  serviceId?: string;

  @IsOptional()
  @IsString()
  productId?: string;
}
