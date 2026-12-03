import { WalletType } from '@prisma/client';
import {
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class UpdateWalletDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Tên ví không được để trống' })
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsEnum(WalletType, {
    message: 'Loại ví phải là CASH, BANK, E_WALLET hoặc CREDIT_CARD',
  })
  type?: WalletType;

  @IsOptional()
  @IsBoolean()
  isArchived?: boolean;
}
