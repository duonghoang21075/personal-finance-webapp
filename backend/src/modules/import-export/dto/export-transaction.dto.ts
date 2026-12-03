import { Type } from 'class-transformer';
import { IsDateString, IsIn, IsInt, IsOptional, Min } from 'class-validator';

export class ExportTransactionDto {
  @IsOptional()
  @IsIn(['xlsx', 'csv'], { message: 'format phải là xlsx hoặc csv' })
  format?: 'xlsx' | 'csv' = 'xlsx';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  walletId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  categoryId?: number;

  @IsOptional()
  @IsDateString()
  fromDate?: string;

  @IsOptional()
  @IsDateString()
  toDate?: string;
}
