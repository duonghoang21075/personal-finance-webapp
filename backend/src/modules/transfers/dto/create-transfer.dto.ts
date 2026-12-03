import { Type } from 'class-transformer';
import {
  IsDateString,
  IsInt,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateTransferDto {
  @Type(() => Number)
  @IsInt({ message: 'fromWalletId phải là số nguyên dương' })
  @Min(1)
  fromWalletId: number;

  @Type(() => Number)
  @IsInt({ message: 'toWalletId phải là số nguyên dương' })
  @Min(1)
  toWalletId: number;

  @Type(() => Number)
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'Số tiền chuyển phải là số hợp lệ (tối đa 2 chữ số thập phân)' },
  )
  @IsPositive({ message: 'Số tiền chuyển phải lớn hơn 0' })
  amount: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'Phí chuyển phải là số hợp lệ (tối đa 2 chữ số thập phân)' },
  )
  @Min(0, { message: 'Phí chuyển không được nhỏ hơn 0' })
  fee?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  @IsOptional()
  @IsDateString({}, { message: 'transferDate phải đúng định dạng ISO 8601' })
  transferDate?: string;
}
