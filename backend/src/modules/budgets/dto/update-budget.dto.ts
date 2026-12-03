import { BudgetPeriod } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsPositive,
} from 'class-validator';

export class UpdateBudgetDto {
  @IsOptional()
  @Type(() => Number)
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'Hạn mức ngân sách phải là số hợp lệ (tối đa 2 chữ số thập phân)' },
  )
  @IsPositive({ message: 'Hạn mức ngân sách phải lớn hơn 0' })
  amount?: number;

  @IsOptional()
  @IsEnum(BudgetPeriod, { message: 'Chu kỳ ngân sách phải là WEEKLY hoặc MONTHLY' })
  period?: BudgetPeriod;

  @IsOptional()
  @IsDateString({}, { message: 'startDate phải đúng định dạng ngày (YYYY-MM-DD)' })
  startDate?: string;

  @IsOptional()
  @IsDateString({}, { message: 'endDate phải đúng định dạng ngày (YYYY-MM-DD)' })
  endDate?: string;
}
