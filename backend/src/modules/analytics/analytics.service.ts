import { Injectable } from '@nestjs/common';
import { Prisma, TransactionType } from '@prisma/client';
import { createHash } from 'node:crypto';
import { PrismaService } from '../../prisma/prisma.service.js';
import { RedisService } from '../../redis/redis.service.js';
import {
  ByCategoryQueryDto,
  CashflowQueryDto,
  SummaryQueryDto,
} from './dto/analytics-query.dto.js';

const ANALYTICS_CACHE_TTL_SECONDS = 60;

@Injectable()
export class AnalyticsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redisService: RedisService,
  ) {}

  async getSummary(userId: number, query: SummaryQueryDto) {
    return this.getOrSetCache(userId, 'summary', query, async () => {
      const dateFilter = this.buildDateRangeFilter(query.fromDate, query.toDate);

      const [groupedTx, walletAggregate] = await Promise.all([
        this.prisma.transaction.groupBy({
          by: ['type'],
          where: {
            userId,
            deletedAt: null,
            ...(dateFilter ? { transactionDate: dateFilter } : {}),
          },
          _sum: { amount: true },
        }),
        this.prisma.wallet.aggregate({
          where: {
            userId,
            deletedAt: null,
            isArchived: false,
          },
          _sum: { balance: true },
        }),
      ]);

      let totalIncome = new Prisma.Decimal(0);
      let totalExpense = new Prisma.Decimal(0);

      for (const row of groupedTx) {
        const sum = row._sum.amount ?? new Prisma.Decimal(0);
        if (row.type === TransactionType.INCOME) {
          totalIncome = sum;
        } else if (row.type === TransactionType.EXPENSE) {
          totalExpense = sum;
        }
      }

      const netBalance = totalIncome.minus(totalExpense);
      const totalWalletBalance =
        walletAggregate._sum.balance ?? new Prisma.Decimal(0);

      return {
        totalIncome: totalIncome.toString(),
        totalExpense: totalExpense.toString(),
        netBalance: netBalance.toString(),
        totalWalletBalance: totalWalletBalance.toString(),
      };
    });
  }

  async getByCategory(userId: number, query: ByCategoryQueryDto) {
    return this.getOrSetCache(userId, 'by-category', query, async () => {
      const type = query.type ?? TransactionType.EXPENSE;
      const dateFilter = this.buildDateRangeFilter(query.fromDate, query.toDate);

      const grouped = await this.prisma.transaction.groupBy({
        by: ['categoryId'],
        where: {
          userId,
          deletedAt: null,
          type,
          ...(dateFilter ? { transactionDate: dateFilter } : {}),
        },
        _sum: { amount: true },
        _count: { id: true },
      });

      if (grouped.length === 0) {
        return {
          type,
          totalAmount: '0',
          items: [],
        };
      }

      const categoryIds = grouped.map((g) => g.categoryId);
      const categories = await this.prisma.category.findMany({
        where: { id: { in: categoryIds } },
        select: { id: true, name: true, icon: true, color: true },
      });
      const categoryMap = new Map(categories.map((c) => [c.id, c]));

      let totalAmount = new Prisma.Decimal(0);
      for (const g of grouped) {
        totalAmount = totalAmount.plus(g._sum.amount ?? new Prisma.Decimal(0));
      }

      const items = grouped
        .map((g) => {
          const amountDecimal = g._sum.amount ?? new Prisma.Decimal(0);
          const percentageDecimal = totalAmount.gt(new Prisma.Decimal(0))
            ? amountDecimal.div(totalAmount).mul(100).toDecimalPlaces(2)
            : new Prisma.Decimal(0);
          const cat = categoryMap.get(g.categoryId);

          return {
            categoryId: g.categoryId,
            categoryName: cat?.name ?? 'Không xác định',
            icon: cat?.icon ?? null,
            color: cat?.color ?? null,
            amount: amountDecimal.toString(),
            percentage: Number(percentageDecimal.toString()),
            transactionCount: g._count.id,
          };
        })
        .sort((a, b) =>
          new Prisma.Decimal(b.amount).comparedTo(new Prisma.Decimal(a.amount)),
        );

      return {
        type,
        totalAmount: totalAmount.toString(),
        items,
      };
    });
  }

  async getCashflow(userId: number, query: CashflowQueryDto) {
    return this.getOrSetCache(userId, 'cashflow', query, async () => {
      const groupBy = query.groupBy ?? 'day';
      const dateFilter = this.buildDateRangeFilter(query.fromDate, query.toDate);

      const transactions = await this.prisma.transaction.findMany({
        where: {
          userId,
          deletedAt: null,
          ...(dateFilter ? { transactionDate: dateFilter } : {}),
        },
        select: {
          type: true,
          amount: true,
          transactionDate: true,
        },
        orderBy: { transactionDate: 'asc' },
      });

      const buckets = new Map<
        string,
        { income: Prisma.Decimal; expense: Prisma.Decimal }
      >();

      for (const tx of transactions) {
        const vnDate = new Intl.DateTimeFormat('en-CA', {
          timeZone: 'Asia/Ho_Chi_Minh',
        }).format(tx.transactionDate); // YYYY-MM-DD

        const periodKey = groupBy === 'month' ? vnDate.slice(0, 7) : vnDate;

        const bucket = buckets.get(periodKey) ?? {
          income: new Prisma.Decimal(0),
          expense: new Prisma.Decimal(0),
        };

        if (tx.type === TransactionType.INCOME) {
          bucket.income = bucket.income.plus(tx.amount);
        } else {
          bucket.expense = bucket.expense.plus(tx.amount);
        }

        buckets.set(periodKey, bucket);
      }

      const items = Array.from(buckets.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([period, totals]) => ({
          period,
          income: totals.income.toString(),
          expense: totals.expense.toString(),
          net: totals.income.minus(totals.expense).toString(),
        }));

      return {
        groupBy,
        items,
      };
    });
  }

  private buildDateRangeFilter(
    fromDate?: string,
    toDate?: string,
  ): Prisma.DateTimeFilter | undefined {
    if (!fromDate && !toDate) {
      return undefined;
    }

    const filter: Prisma.DateTimeFilter = {};
    if (fromDate) {
      filter.gte = /^\d{4}-\d{2}-\d{2}$/.test(fromDate)
        ? new Date(`${fromDate}T00:00:00.000+07:00`)
        : new Date(fromDate);
    }
    if (toDate) {
      filter.lte = /^\d{4}-\d{2}-\d{2}$/.test(toDate)
        ? new Date(`${toDate}T23:59:59.999+07:00`)
        : new Date(toDate);
    }
    return filter;
  }

  private async getOrSetCache<T>(
    userId: number,
    endpoint: string,
    query: object,
    loader: () => Promise<T>,
  ): Promise<T> {
    const normalized = JSON.stringify(
      Object.entries(query as Record<string, unknown>)
        .filter(([, v]) => v !== undefined && v !== null && v !== '')
        .sort(([a], [b]) => a.localeCompare(b)),
    );
    const queryHash = createHash('sha256')
      .update(normalized)
      .digest('hex')
      .slice(0, 16);
    const cacheKey = `cache:analytics:${userId}:${endpoint}:${queryHash}`;

    const cached = await this.redisService.get(cacheKey);
    if (cached) {
      return JSON.parse(cached) as T;
    }

    const data = await loader();
    await this.redisService.set(
      cacheKey,
      JSON.stringify(data),
      ANALYTICS_CACHE_TTL_SECONDS,
    );
    return data;
  }
}
