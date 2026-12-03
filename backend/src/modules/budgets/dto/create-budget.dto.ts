import { BudgetPeriod } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsPositive,
  Min,
} from 'class-validator';

export class CreateBudgetDto {
  @Type(() => Number)
  @IsInt({ message: 'categoryId phải là số nguyên dương' })
  @Min(1)
  categoryId: number;

  @Type(() => Number)
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'Hạn mức ngân sách phải là số hợp lệ (tối đa 2 chữ số thập phân)' },
  )
  @IsPositive({ message: 'Hạn mức ngân sách phải lớn hơn 0' })
  amount: number;

  @IsEnum(BudgetPeriod, { message: 'Chu kỳ ngân sách phải là WEEKLY hoặc MONTHLY' })
  period: BudgetPeriod;

  @IsDateString({}, { message: 'startDate phải đúng định dạng ngày (YYYY-MM-DD)' })
  startDate: string;

  @IsDateString({}, { message: 'endDate phải đúng định dạng ngày (YYYY-MM-DD)' })
  endDate: string;
}
