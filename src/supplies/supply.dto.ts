import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsDateString,
  IsIn,
  IsObject,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';

// Пути штатного загрузчика фотографий и первой поставки из комплекта сайта.
const photoPath =
  /^\/(?:uploads\/[a-f0-9-]{36}\.(?:jpe?g|png|webp|gif)|photo\/postavki\/r24-ulyanovsk\/(?:pogruzka|nakladki|komplekt|relsy-r24)\.jpg)$/;

class SupplyPhotoDto {
  @Matches(photoPath)
  src!: string;

  @IsString()
  @MaxLength(250)
  alt!: string;
}

export class SupplyDto {
  @Matches(/\S/)
  @MaxLength(200)
  title!: string;

  @Matches(/\S/)
  @MaxLength(10000)
  description!: string;

  @IsIn(['draft', 'published'])
  status!: 'draft' | 'published';

  @IsArray()
  @ArrayMaxSize(12)
  @IsObject({ each: true })
  @ArrayUnique((photo: SupplyPhotoDto) => photo?.src)
  @ValidateNested({ each: true })
  @Type(() => SupplyPhotoDto)
  photos!: SupplyPhotoDto[];
}

export class UpdateSupplyDto extends SupplyDto {
  @IsDateString({ strict: true })
  updatedAt!: string;
}
