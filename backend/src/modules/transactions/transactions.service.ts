import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma, TransactionType } from '@prisma/client';
import { BusinessException } from '../../common/exceptions/business.exception.js';
import { ErrorCode } from '../../common/exceptions/error-codes.enum.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { RedisService } from '../../redis/redis.service.js';
import { BudgetsService } from '../budgets/budgets.service.js';
import { CreateTransactionDto } from './dto/create-transaction.dto.js';
import { QueryTransactionDto } from './dto/query-transaction.dto.js';
import { UpdateTransactionDto } from './dto/update-transaction.dto.js';

@Injectable()
export class TransactionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly budgetsService: BudgetsService,
    private readonly redisService: RedisService,
  ) {}

  async create(userId: number, dto: CreateTransactionDto) {
    const amount = new Prisma.Decimal(dto.amount.toString());
    const transactionDate = dto.transactionDate
      ? new Date(dto.transactionDate)
      : new Date();

    const created = await this.prisma.$transaction(async (tx) => {
      const wallet = await tx.wallet.findFirst({
        where: {
          id: dto.walletId,
          userId,
          deletedAt: null,
        },
      });

      if (!wallet) {
        throw new BusinessException(
          ErrorCode.WALLET_NOT_FOUND,
          `Không tìm thấy ví với id ${dto.walletId}`,
          HttpStatus.NOT_FOUND,
        );
      }

      await this.validateCategory(tx, userId, dto.categoryId, dto.type);

      let nextBalance: Prisma.Decimal;
      if (dto.type === TransactionType.INCOME) {
        nextBalance = wallet.balance.plus(amount);
      } else {
        if (!wallet.balance.gte(amount)) {
          throw new BusinessException(
            ErrorCode.INSUFFICIENT_BALANCE,
            'Số dư ví không đủ để thực hiện giao dịch chi tiêu',
            HttpStatus.BAD_REQUEST,
          );
        }
        nextBalance = wallet.balance.minus(amount);
      }

      await tx.wallet.update({
        where: { id: wallet.id },
        data: { balance: nextBalance },
      });

      return tx.transaction.create({
        data: {
          userId,
          walletId: wallet.id,
          categoryId: dto.categoryId,
          type: dto.type,
          amount,
          note: dto.note?.trim() ?? null,
          transactionDate,
        },
        include: {
          wallet: true,
          category: true,
        },
      });
    });

    await this.invalidateAnalyticsCache(userId);

    if (created.type === TransactionType.EXPENSE) {
      const budgetAlert = await this.budgetsService.checkBudgetAlert(
        userId,
        created.categoryId,
        created.transactionDate,
      );
      if (budgetAlert) {
        return { ...created, budgetAlert };
      }
    }

    return created;
  }

  async findAll(userId: number, query: QueryTransactionDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.TransactionWhereInput = {
      userId,
      deletedAt: null,
      ...(query.walletId !== undefined ? { walletId: query.walletId } : {}),
      ...(query.categoryId !== undefined
        ? { categoryId: query.categoryId }
        : {}),
      ...(query.type !== undefined ? { type: query.type } : {}),
    };

    if (query.fromDate || query.toDate) {
      where.transactionDate = {
        ...(query.fromDate ? { gte: new Date(query.fromDate) } : {}),
        ...(query.toDate ? { lte: new Date(query.toDate) } : {}),
      };
    }

    if (query.minAmount !== undefined || query.maxAmount !== undefined) {
      where.amount = {
        ...(query.minAmount !== undefined
          ? { gte: new Prisma.Decimal(query.minAmount.toString()) }
          : {}),
        ...(query.maxAmount !== undefined
          ? { lte: new Prisma.Decimal(query.maxAmount.toString()) }
          : {}),
      };
    }

    if (query.keyword && query.keyword.trim().length > 0) {
      where.note = {
        contains: query.keyword.trim(),
        mode: 'insensitive',
      };
    }

    const sortBy = query.sortBy ?? 'transactionDate';
    const order = query.order ?? 'desc';

    const [items, totalItems] = await Promise.all([
      this.prisma.transaction.findMany({
        where,
        include: {
          wallet: true,
          category: true,
        },
        orderBy: [{ [sortBy]: order }, { id: 'desc' }],
        skip,
        take: limit,
      }),
      this.prisma.transaction.count({ where }),
    ]);

    return {
      items,
      pagination: {
        page,
        limit,
        totalItems,
        totalPages: Math.ceil(totalItems / limit),
      },
    };
  }

  async update(userId: number, id: number, dto: UpdateTransactionDto) {
    const updated = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.transaction.findFirst({
        where: {
          id,
          userId,
          deletedAt: null,
        },
      });

      if (!existing) {
        throw new BusinessException(
          ErrorCode.TRANSACTION_NOT_FOUND,
          `Không tìm thấy giao dịch với id ${id}`,
          HttpStatus.NOT_FOUND,
        );
      }

      const targetWalletId = dto.walletId ?? existing.walletId;
      const targetCategoryId = dto.categoryId ?? existing.categoryId;
      const targetType = dto.type ?? existing.type;
      const targetAmount =
        dto.amount !== undefined
          ? new Prisma.Decimal(dto.amount.toString())
          : existing.amount;
      const targetNote =
        dto.note !== undefined ? dto.note.trim() : existing.note;
      const targetDate =
        dto.transactionDate !== undefined
          ? new Date(dto.transactionDate)
          : existing.transactionDate;

      await this.validateCategory(tx, userId, targetCategoryId, targetType);

      // 1. Revert old transaction's effect on old wallet
      const oldWallet = await tx.wallet.findFirst({
        where: {
          id: existing.walletId,
          userId,
          deletedAt: null,
        },
      });

      if (!oldWallet) {
        throw new BusinessException(
          ErrorCode.WALLET_NOT_FOUND,
          `Không tìm thấy ví cũ với id ${existing.walletId}`,
          HttpStatus.NOT_FOUND,
        );
      }

      const revertedOldBalance =
        existing.type === TransactionType.INCOME
          ? oldWallet.balance.minus(existing.amount)
          : oldWallet.balance.plus(existing.amount);

      if (
        targetWalletId !== existing.walletId &&
        revertedOldBalance.lt(new Prisma.Decimal(0))
      ) {
        throw new BusinessException(
          ErrorCode.INSUFFICIENT_BALANCE,
          'Số dư ví cũ không đủ để hoàn tác giao dịch thu nhập trước đó',
          HttpStatus.BAD_REQUEST,
        );
      }

      await tx.wallet.update({
        where: { id: oldWallet.id },
        data: { balance: revertedOldBalance },
      });

      // 2. Apply new transaction's effect on target wallet (re-read inside tx)
      const targetWallet = await tx.wallet.findFirst({
        where: {
          id: targetWalletId,
          userId,
          deletedAt: null,
        },
      });

      if (!targetWallet) {
        throw new BusinessException(
          ErrorCode.WALLET_NOT_FOUND,
          `Không tìm thấy ví với id ${targetWalletId}`,
          HttpStatus.NOT_FOUND,
        );
      }

      let finalTargetBalance: Prisma.Decimal;
      if (targetType === TransactionType.INCOME) {
        finalTargetBalance = targetWallet.balance.plus(targetAmount);
      } else {
        if (!targetWallet.balance.gte(targetAmount)) {
          throw new BusinessException(
            ErrorCode.INSUFFICIENT_BALANCE,
            'Số dư ví không đủ để áp dụng giao dịch chi tiêu mới',
            HttpStatus.BAD_REQUEST,
          );
        }
        finalTargetBalance = targetWallet.balance.minus(targetAmount);
      }

      await tx.wallet.update({
        where: { id: targetWallet.id },
        data: { balance: finalTargetBalance },
      });

      return tx.transaction.update({
        where: { id: existing.id },
        data: {
          walletId: targetWalletId,
          categoryId: targetCategoryId,
          type: targetType,
          amount: targetAmount,
          note: targetNote,
          transactionDate: targetDate,
        },
        include: {
          wallet: true,
          category: true,
        },
      });
    });

    await this.invalidateAnalyticsCache(userId);

    if (updated.type === TransactionType.EXPENSE) {
      const budgetAlert = await this.budgetsService.checkBudgetAlert(
        userId,
        updated.categoryId,
        updated.transactionDate,
      );
      if (budgetAlert) {
        return { ...updated, budgetAlert };
      }
    }

    return updated;
  }

  async remove(userId: number, id: number) {
    const result = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.transaction.findFirst({
        where: {
          id,
          userId,
          deletedAt: null,
        },
      });

      if (!existing) {
        throw new BusinessException(
          ErrorCode.TRANSACTION_NOT_FOUND,
          `Không tìm thấy giao dịch với id ${id}`,
          HttpStatus.NOT_FOUND,
        );
      }

      const wallet = await tx.wallet.findFirst({
        where: {
          id: existing.walletId,
          userId,
        },
      });

      if (!wallet) {
        throw new BusinessException(
          ErrorCode.WALLET_NOT_FOUND,
          `Không tìm thấy ví với id ${existing.walletId}`,
          HttpStatus.NOT_FOUND,
        );
      }

      const revertedBalance =
        existing.type === TransactionType.INCOME
          ? wallet.balance.minus(existing.amount)
          : wallet.balance.plus(existing.amount);

      if (revertedBalance.lt(new Prisma.Decimal(0))) {
        throw new BusinessException(
          ErrorCode.INSUFFICIENT_BALANCE,
          'Số dư ví không đủ để hoàn tác giao dịch thu nhập này',
          HttpStatus.BAD_REQUEST,
        );
      }

      await tx.wallet.update({
        where: { id: wallet.id },
        data: { balance: revertedBalance },
      });

      const deletedAt = new Date();
      await tx.transaction.update({
        where: { id: existing.id },
        data: { deletedAt },
      });

      return { id: existing.id, deletedAt };
    });

    await this.invalidateAnalyticsCache(userId);
    return result;
  }

  private async invalidateAnalyticsCache(userId: number): Promise<void> {
    await this.redisService.delByPattern(`cache:analytics:${userId}:*`);
  }

  private async validateCategory(
    tx: Prisma.TransactionClient,
    userId: number,
    categoryId: number,
    expectedType: TransactionType,
  ): Promise<void> {
    const category = await tx.category.findFirst({
      where: {
        id: categoryId,
        deletedAt: null,
        OR: [{ userId: null }, { userId }],
      },
    });

    if (!category) {
      throw new BusinessException(
        ErrorCode.CATEGORY_NOT_FOUND,
        `Không tìm thấy danh mục với id ${categoryId}`,
        HttpStatus.NOT_FOUND,
      );
    }

    if (category.type !== expectedType) {
      throw new BusinessException(
        ErrorCode.CATEGORY_TYPE_MISMATCH,
        `Danh mục "${category.name}" có loại ${category.type}, không khớp với giao dịch ${expectedType}`,
        HttpStatus.BAD_REQUEST,
      );
    }
  }
}
