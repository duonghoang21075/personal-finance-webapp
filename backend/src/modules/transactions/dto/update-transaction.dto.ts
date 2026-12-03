import { TransactionType } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class UpdateTransactionDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'walletId phải là số nguyên dương' })
  @Min(1)
  walletId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'categoryId phải là số nguyên dương' })
  @Min(1)
  categoryId?: number;

  @IsOptional()
  @IsEnum(TransactionType, {
    message: 'Loại giao dịch phải là INCOME hoặc EXPENSE',
  })
  type?: TransactionType;

  @IsOptional()
  @Type(() => Number)
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'Số tiền phải là số hợp lệ (tối đa 2 chữ số thập phân)' },
  )
  @IsPositive({ message: 'Số tiền giao dịch phải lớn hơn 0' })
  amount?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  @IsOptional()
  @IsDateString({}, { message: 'transactionDate phải đúng định dạng ISO 8601' })
  transactionDate?: string;
}
