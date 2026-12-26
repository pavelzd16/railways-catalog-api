import {
  IsString,
  IsUUID,
  IsOptional,
  IsEmail,
  IsBoolean,
  Equals,
  Matches,
  IsArray,
  ValidateNested,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { CreateOrderItemDto } from './create-order-item.dto';
import { PolicyAcceptedTransform } from '../../common/policy-accepted.transform';
import { parseJsonFormArrayOf } from 'src/common/json-form-field';

export class CreateOrderDto {
  @IsOptional()
  @IsUUID('4')
  idempotencyKey?: string;

  @IsString()
  name!: string;

  @IsString()
  @Matches(/^\+7 \(\d{3}\) \d{3}-\d{2}-\d{2}$/, {
    message: 'Телефон должен быть в формате +7 (XXX) XXX-XX-XX',
  })
  phone!: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsString()
  comment?: string;

  @PolicyAcceptedTransform()
  @IsBoolean()
  @Equals(true, {
    message: 'Необходимо согласие с политикой конфиденциальности',
  })
  policyAccepted!: boolean;

  @Transform(({ value }: { value: unknown }) =>
    parseJsonFormArrayOf(CreateOrderItemDto, value),
  )
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateOrderItemDto)
  items!: CreateOrderItemDto[];
}
