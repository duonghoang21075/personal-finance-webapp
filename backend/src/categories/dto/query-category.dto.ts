import { TransactionType } from '@prisma/client';
import { IsEnum, IsOptional } from 'class-validator';

export class QueryCategoryDto {
  @IsOptional()
  @IsEnum(TransactionType, {
    message: 'Loại danh mục phải là INCOME hoặc EXPENSE',
  })
  type?: TransactionType;
}
