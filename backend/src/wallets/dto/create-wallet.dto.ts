import { WalletType } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateWalletDto {
  @IsString()
  @IsNotEmpty({ message: 'Tên ví không được để trống' })
  @MaxLength(100)
  name: string;

  @IsEnum(WalletType, {
    message: 'Loại ví phải là CASH, BANK, E_WALLET hoặc CREDIT_CARD',
  })
  type: WalletType;

  @IsOptional()
  @Type(() => Number)
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'Số dư ban đầu phải là số hợp lệ (tối đa 2 chữ số thập phân)' },
  )
  @Min(0, { message: 'Số dư ban đầu không được nhỏ hơn 0' })
  initialBalance?: number;
}
