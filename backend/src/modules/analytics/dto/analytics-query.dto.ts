import { TransactionType } from '@prisma/client';
import { IsDateString, IsEnum, IsIn, IsOptional } from 'class-validator';

export class SummaryQueryDto {
  @IsOptional()
  @IsDateString({}, { message: 'fromDate phải đúng định dạng ISO 8601' })
  fromDate?: string;

  @IsOptional()
  @IsDateString({}, { message: 'toDate phải đúng định dạng ISO 8601' })
  toDate?: string;
}

export class ByCategoryQueryDto extends SummaryQueryDto {
  @IsOptional()
  @IsEnum(TransactionType, {
    message: 'type phải là INCOME hoặc EXPENSE',
  })
  type?: TransactionType = TransactionType.EXPENSE;
}

export class CashflowQueryDto extends SummaryQueryDto {
  @IsOptional()
  @IsIn(['day', 'month'], { message: 'groupBy phải là day hoặc month' })
  groupBy?: 'day' | 'month' = 'day';
}
