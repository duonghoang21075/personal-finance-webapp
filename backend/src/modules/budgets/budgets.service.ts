import { HttpStatus, Injectable } from '@nestjs/common';
import { Budget, Category, Prisma, TransactionType } from '@prisma/client';
import { BusinessException } from '../../common/exceptions/business.exception.js';
import { ErrorCode } from '../../common/exceptions/error-codes.enum.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CreateBudgetDto } from './dto/create-budget.dto.js';
import { UpdateBudgetDto } from './dto/update-budget.dto.js';

export interface BudgetAlert {
  budgetId: number;
  categoryId: number;
  categoryName: string;
  budgetAmount: string;
  spentAmount: string;
  remainingAmount: string;
  percentage: number;
  isWarning: boolean;
  isExceeded: boolean;
  message: string;
}

type BudgetWithCategory = Budget & { category: Category };

@Injectable()
export class BudgetsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: number, dto: CreateBudgetDto) {
    const startDate = this.toDateOnly(dto.startDate);
    const endDate = this.toDateOnly(dto.endDate);

    if (endDate.getTime() <= startDate.getTime()) {
      throw new BusinessException(
        ErrorCode.INVALID_BUDGET_PERIOD,
        'Ngày kết thúc (endDate) phải lớn hơn ngày bắt đầu (startDate)',
        HttpStatus.BAD_REQUEST,
      );
    }

    const category = await this.prisma.category.findFirst({
      where: {
        id: dto.categoryId,
        deletedAt: null,
        OR: [{ userId: null }, { userId }],
      },
    });

    if (!category) {
      throw new BusinessException(
        ErrorCode.CATEGORY_NOT_FOUND,
        `Không tìm thấy danh mục với id ${dto.categoryId}`,
        HttpStatus.NOT_FOUND,
      );
    }

    if (category.type !== TransactionType.EXPENSE) {
      throw new BusinessException(
        ErrorCode.INVALID_BUDGET_PERIOD,
        'Ngân sách chỉ được thiết lập cho danh mục chi tiêu (EXPENSE)',
        HttpStatus.BAD_REQUEST,
      );
    }

    await this.assertNoOverlappingBudget(
      userId,
      dto.categoryId,
      startDate,
      endDate,
    );

    const budget = await this.prisma.budget.create({
      data: {
        userId,
        categoryId: dto.categoryId,
        amount: new Prisma.Decimal(dto.amount.toString()),
        period: dto.period,
        startDate,
        endDate,
      },
      include: { category: true },
    });

    return this.enrichBudgetWithProgress(userId, budget);
  }

  async findAll(userId: number) {
    const budgets = await this.prisma.budget.findMany({
      where: { userId },
      include: { category: true },
      orderBy: [{ startDate: 'desc' }, { id: 'desc' }],
    });

    const allCategories = await this.prisma.category.findMany({
      where: {
        deletedAt: null,
        OR: [{ userId: null }, { userId }],
      },
      select: { id: true, parentId: true },
    });

    return Promise.all(
      budgets.map((budget) =>
        this.enrichBudgetWithProgress(userId, budget, allCategories),
      ),
    );
  }

  async update(userId: number, id: number, dto: UpdateBudgetDto) {
    const existing = await this.prisma.budget.findFirst({
      where: { id, userId },
    });

    if (!existing) {
      throw new BusinessException(
        ErrorCode.BUDGET_NOT_FOUND,
        `Không tìm thấy ngân sách với id ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }

    const startDate = dto.startDate
      ? this.toDateOnly(dto.startDate)
      : existing.startDate;
    const endDate = dto.endDate
      ? this.toDateOnly(dto.endDate)
      : existing.endDate;

    if (endDate.getTime() <= startDate.getTime()) {
      throw new BusinessException(
        ErrorCode.INVALID_BUDGET_PERIOD,
        'Ngày kết thúc (endDate) phải lớn hơn ngày bắt đầu (startDate)',
        HttpStatus.BAD_REQUEST,
      );
    }

    await this.assertNoOverlappingBudget(
      userId,
      existing.categoryId,
      startDate,
      endDate,
      existing.id,
    );

    const updated = await this.prisma.budget.update({
      where: { id: existing.id },
      data: {
        ...(dto.amount !== undefined
          ? { amount: new Prisma.Decimal(dto.amount.toString()) }
          : {}),
        ...(dto.period !== undefined ? { period: dto.period } : {}),
        startDate,
        endDate,
      },
      include: { category: true },
    });

    return this.enrichBudgetWithProgress(userId, updated);
  }

  async remove(userId: number, id: number) {
    const existing = await this.prisma.budget.findFirst({
      where: { id, userId },
    });

    if (!existing) {
      throw new BusinessException(
        ErrorCode.BUDGET_NOT_FOUND,
        `Không tìm thấy ngân sách với id ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }

    await this.prisma.budget.delete({ where: { id: existing.id } });
    return { id: existing.id, deleted: true };
  }

  async checkBudgetAlert(
    userId: number,
    categoryId: number,
    transactionDate: Date,
  ): Promise<BudgetAlert | null> {
    const allCategories = await this.prisma.category.findMany({
      where: {
        deletedAt: null,
        OR: [{ userId: null }, { userId }],
      },
      select: { id: true, parentId: true },
    });

    const ancestorIds = this.collectAncestorCategoryIds(
      categoryId,
      allCategories,
    );
    const txVnDate = this.toVnDateOnly(transactionDate);

    const matchingBudgets = await this.prisma.budget.findMany({
      where: {
        userId,
        categoryId: { in: ancestorIds },
        startDate: { lte: txVnDate },
        endDate: { gte: txVnDate },
      },
      include: { category: true },
    });

    if (matchingBudgets.length === 0) {
      return null;
    }

    let highestAlert: BudgetAlert | null = null;

    for (const budget of matchingBudgets) {
      const progress = await this.enrichBudgetWithProgress(
        userId,
        budget,
        allCategories,
      );

      if (progress.percentage >= 80) {
        const alert: BudgetAlert = {
          budgetId: budget.id,
          categoryId: budget.categoryId,
          categoryName: budget.category.name,
          budgetAmount: budget.amount.toString(),
          spentAmount: progress.spentAmount,
          remainingAmount: progress.remainingAmount,
          percentage: progress.percentage,
          isWarning: progress.isWarning,
          isExceeded: progress.isExceeded,
          message: progress.isExceeded
            ? `Chi tiêu danh mục "${budget.category.name}" đã vượt hạn mức ngân sách (${progress.percentage}%)`
            : `Chi tiêu danh mục "${budget.category.name}" đã đạt ${progress.percentage}% hạn mức ngân sách`,
        };

        if (!highestAlert || alert.percentage > highestAlert.percentage) {
          highestAlert = alert;
        }
      }
    }

    return highestAlert;
  }

  private async enrichBudgetWithProgress(
    userId: number,
    budget: BudgetWithCategory,
    cachedCategories?: Array<{ id: number; parentId: number | null }>,
  ) {
    const categories =
      cachedCategories ??
      (await this.prisma.category.findMany({
        where: {
          deletedAt: null,
          OR: [{ userId: null }, { userId }],
        },
        select: { id: true, parentId: true },
      }));

    const categoryIds = this.collectDescendantCategoryIds(
      budget.categoryId,
      categories,
    );

    const startStr = budget.startDate.toISOString().slice(0, 10);
    const endStr = budget.endDate.toISOString().slice(0, 10);

    const aggregate = await this.prisma.transaction.aggregate({
      where: {
        userId,
        deletedAt: null,
        type: TransactionType.EXPENSE,
        categoryId: { in: categoryIds },
        transactionDate: {
          gte: new Date(`${startStr}T00:00:00.000+07:00`),
          lte: new Date(`${endStr}T23:59:59.999+07:00`),
        },
      },
      _sum: { amount: true },
    });

    const spentDecimal = aggregate._sum.amount ?? new Prisma.Decimal(0);
    const remainingDecimal = budget.amount.minus(spentDecimal);

    const percentageDecimal = budget.amount.gt(new Prisma.Decimal(0))
      ? spentDecimal.div(budget.amount).mul(100).toDecimalPlaces(2)
      : new Prisma.Decimal(0);
    const percentage = Number(percentageDecimal.toString());

    const isWarning = percentage >= 80 && percentage < 100;
    const isExceeded = percentage >= 100;

    return {
      ...budget,
      spentAmount: spentDecimal.toString(),
      remainingAmount: remainingDecimal.toString(),
      percentage,
      isWarning,
      isExceeded,
    };
  }

  private async assertNoOverlappingBudget(
    userId: number,
    categoryId: number,
    startDate: Date,
    endDate: Date,
    excludeBudgetId?: number,
  ): Promise<void> {
    const conflict = await this.prisma.budget.findFirst({
      where: {
        userId,
        categoryId,
        ...(excludeBudgetId !== undefined
          ? { id: { not: excludeBudgetId } }
          : {}),
        startDate: { lte: endDate },
        endDate: { gte: startDate },
      },
      select: { id: true },
    });

    if (conflict) {
      throw new BusinessException(
        ErrorCode.BUDGET_ALREADY_EXISTS,
        'Đã tồn tại ngân sách trùng kỳ cho danh mục này',
        HttpStatus.CONFLICT,
      );
    }
  }

  private collectDescendantCategoryIds(
    rootCategoryId: number,
    categories: Array<{ id: number; parentId: number | null }>,
  ): number[] {
    const result = new Set<number>([rootCategoryId]);
    let added = true;

    while (added) {
      added = false;
      for (const cat of categories) {
        if (
          cat.parentId !== null &&
          result.has(cat.parentId) &&
          !result.has(cat.id)
        ) {
          result.add(cat.id);
          added = true;
        }
      }
    }

    return Array.from(result);
  }

  private collectAncestorCategoryIds(
    categoryId: number,
    categories: Array<{ id: number; parentId: number | null }>,
  ): number[] {
    const byId = new Map<number, number | null>();
    for (const cat of categories) {
      byId.set(cat.id, cat.parentId);
    }

    const result: number[] = [];
    let current: number | null | undefined = categoryId;
    const visited = new Set<number>();

    while (current !== null && current !== undefined && !visited.has(current)) {
      visited.add(current);
      result.push(current);
      current = byId.get(current);
    }

    return result;
  }

  private toDateOnly(raw: string): Date {
    const datePart = raw.slice(0, 10);
    return new Date(`${datePart}T00:00:00.000Z`);
  }

  private toVnDateOnly(date: Date): Date {
    const vnDateStr = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
    }).format(date);
    return new Date(`${vnDateStr}T00:00:00.000Z`);
  }
}
