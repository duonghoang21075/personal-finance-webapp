import { RecurringFrequency, TransactionType } from '@prisma/client';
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

export class CreateRecurringDto {
  @Type(() => Number)
  @IsInt({ message: 'walletId phải là số nguyên dương' })
  @Min(1)
  walletId: number;

  @Type(() => Number)
  @IsInt({ message: 'categoryId phải là số nguyên dương' })
  @Min(1)
  categoryId: number;

  @IsEnum(TransactionType, {
    message: 'Loại giao dịch phải là INCOME hoặc EXPENSE',
  })
  type: TransactionType;

  @Type(() => Number)
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'Số tiền phải là số hợp lệ (tối đa 2 chữ số thập phân)' },
  )
  @IsPositive({ message: 'Số tiền phải lớn hơn 0' })
  amount: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  @IsEnum(RecurringFrequency, {
    message: 'Tần suất phải là DAILY, WEEKLY, MONTHLY hoặc YEARLY',
  })
  frequency: RecurringFrequency;

  @IsDateString({}, { message: 'startDate phải đúng định dạng ngày (YYYY-MM-DD)' })
  startDate: string;

  @IsOptional()
  @IsDateString({}, { message: 'endDate phải đúng định dạng ngày (YYYY-MM-DD)' })
  endDate?: string;
}
