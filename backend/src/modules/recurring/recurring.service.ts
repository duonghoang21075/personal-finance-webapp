import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron } from '@nestjs/schedule';
import { Prisma, RecurringFrequency, TransactionType } from '@prisma/client';
import { BusinessException } from '../../common/exceptions/business.exception.js';
import { ErrorCode } from '../../common/exceptions/error-codes.enum.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { RedisService } from '../../redis/redis.service.js';
import { CreateRecurringDto } from './dto/create-recurring.dto.js';
import { UpdateRecurringDto } from './dto/update-recurring.dto.js';
import {
  RECURRING_EVENTS,
  type RecurringExecutedEvent,
  type RecurringFailedEvent,
} from './events/recurring.events.js';

const CRON_LOCK_TTL_SECONDS = 300;

@Injectable()
export class RecurringService {
  private readonly logger = new Logger(RecurringService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redisService: RedisService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async create(userId: number, dto: CreateRecurringDto) {
    const startDate = this.toDateOnly(dto.startDate);
    const endDate = dto.endDate ? this.toDateOnly(dto.endDate) : null;

    if (endDate && endDate.getTime() < startDate.getTime()) {
      throw new BusinessException(
        ErrorCode.INVALID_BUDGET_PERIOD,
        'Ngày kết thúc (endDate) phải lớn hơn hoặc bằng ngày bắt đầu (startDate)',
        HttpStatus.BAD_REQUEST,
      );
    }

    await this.validateWalletAndCategory(
      userId,
      dto.walletId,
      dto.categoryId,
      dto.type,
    );

    return this.prisma.recurringTransaction.create({
      data: {
        userId,
        walletId: dto.walletId,
        categoryId: dto.categoryId,
        type: dto.type,
        amount: new Prisma.Decimal(dto.amount.toString()),
        note: dto.note?.trim() ?? null,
        frequency: dto.frequency,
        startDate,
        endDate,
        nextRunDate: startDate,
        isActive: true,
      },
      include: {
        wallet: true,
        category: true,
      },
    });
  }

  async findAll(userId: number) {
    return this.prisma.recurringTransaction.findMany({
      where: { userId },
      include: {
        wallet: true,
        category: true,
      },
      orderBy: [{ isActive: 'desc' }, { nextRunDate: 'asc' }, { id: 'desc' }],
    });
  }

  async update(userId: number, id: number, dto: UpdateRecurringDto) {
    const existing = await this.findOwnedOrThrow(userId, id);

    const walletId = dto.walletId ?? existing.walletId;
    const categoryId = dto.categoryId ?? existing.categoryId;
    const type = dto.type ?? existing.type;
    const startDate = dto.startDate
      ? this.toDateOnly(dto.startDate)
      : existing.startDate;
    const endDate =
      dto.endDate !== undefined
        ? dto.endDate
          ? this.toDateOnly(dto.endDate)
          : null
        : existing.endDate;
    const nextRunDate = dto.nextRunDate
      ? this.toDateOnly(dto.nextRunDate)
      : existing.nextRunDate;

    if (endDate && endDate.getTime() < startDate.getTime()) {
      throw new BusinessException(
        ErrorCode.INVALID_BUDGET_PERIOD,
        'Ngày kết thúc (endDate) phải lớn hơn hoặc bằng ngày bắt đầu (startDate)',
        HttpStatus.BAD_REQUEST,
      );
    }

    await this.validateWalletAndCategory(userId, walletId, categoryId, type);

    return this.prisma.recurringTransaction.update({
      where: { id: existing.id },
      data: {
        walletId,
        categoryId,
        type,
        ...(dto.amount !== undefined
          ? { amount: new Prisma.Decimal(dto.amount.toString()) }
          : {}),
        ...(dto.note !== undefined ? { note: dto.note.trim() } : {}),
        ...(dto.frequency !== undefined ? { frequency: dto.frequency } : {}),
        startDate,
        endDate,
        nextRunDate,
      },
      include: {
        wallet: true,
        category: true,
      },
    });
  }

  async toggle(userId: number, id: number) {
    const existing = await this.findOwnedOrThrow(userId, id);

    return this.prisma.recurringTransaction.update({
      where: { id: existing.id },
      data: { isActive: !existing.isActive },
      include: {
        wallet: true,
        category: true,
      },
    });
  }

  async remove(userId: number, id: number) {
    const existing = await this.findOwnedOrThrow(userId, id);
    await this.prisma.recurringTransaction.delete({
      where: { id: existing.id },
    });
    return { id: existing.id, deleted: true };
  }

  @Cron('0 5 0 * * *', { timeZone: 'Asia/Ho_Chi_Minh' })
  async handleDailyRecurringCron(): Promise<void> {
    await this.executeDueRecurringTransactions(false);
  }

  async runNow() {
    return this.executeDueRecurringTransactions(true);
  }

  private async executeDueRecurringTransactions(releaseLockAfterRun: boolean) {
    const todayStr = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
    }).format(new Date()); // YYYY-MM-DD in Asia/Ho_Chi_Minh
    const todayDate = new Date(`${todayStr}T00:00:00.000Z`);
    const lockKey = `lock:cron:recurring:${todayStr}`;

    const acquired = await this.redisService.setNx(
      lockKey,
      '1',
      CRON_LOCK_TTL_SECONDS,
    );

    if (!acquired) {
      this.logger.log(
        `Skipping recurring job: lock ${lockKey} is already held`,
      );
      return {
        date: todayStr,
        skippedByLock: true,
        processed: 0,
        succeeded: 0,
        failed: 0,
      };
    }

    let processed = 0;
    let succeeded = 0;
    let failed = 0;
    const affectedUsers = new Set<number>();

    try {
      const dueItems = await this.prisma.recurringTransaction.findMany({
        where: {
          isActive: true,
          nextRunDate: { lte: todayDate },
        },
        orderBy: { id: 'asc' },
      });

      for (const item of dueItems) {
        processed += 1;
        try {
          const outcome = await this.prisma.$transaction(async (tx) => {
            const wallet = await tx.wallet.findFirst({
              where: {
                id: item.walletId,
                userId: item.userId,
                deletedAt: null,
              },
            });

            if (!wallet) {
              throw new Error(`Ví ${item.walletId} không tồn tại hoặc đã bị xóa`);
            }

            let nextBalance: Prisma.Decimal;
            if (item.type === TransactionType.INCOME) {
              nextBalance = wallet.balance.plus(item.amount);
            } else {
              if (!wallet.balance.gte(item.amount)) {
                throw new Error(
                  `Số dư ví ${wallet.name} (${wallet.balance.toString()}) không đủ để chi ${item.amount.toString()}`,
                );
              }
              nextBalance = wallet.balance.minus(item.amount);
            }

            await tx.wallet.update({
              where: { id: wallet.id },
              data: { balance: nextBalance },
            });

            const createdTx = await tx.transaction.create({
              data: {
                userId: item.userId,
                walletId: item.walletId,
                categoryId: item.categoryId,
                type: item.type,
                amount: item.amount,
                note: item.note ?? 'Giao dịch định kỳ tự động',
                transactionDate: new Date(),
                recurringId: item.id,
              },
            });

            const nextRunDate = this.advanceDate(
              item.nextRunDate,
              item.frequency,
            );
            const stillActive =
              item.endDate === null ||
              nextRunDate.getTime() <= item.endDate.getTime();

            await tx.recurringTransaction.update({
              where: { id: item.id },
              data: {
                nextRunDate,
                isActive: stillActive,
              },
            });

            return { createdTx, nextRunDate, stillActive };
          });

          succeeded += 1;
          affectedUsers.add(item.userId);

          const executedEvent: RecurringExecutedEvent = {
            recurringId: item.id,
            transactionId: outcome.createdTx.id,
            userId: item.userId,
            walletId: item.walletId,
            type: item.type,
            amount: item.amount.toString(),
            nextRunDate: outcome.nextRunDate.toISOString().slice(0, 10),
            isActive: outcome.stillActive,
          };
          this.eventEmitter.emit(RECURRING_EVENTS.EXECUTED, executedEvent);
        } catch (error) {
          failed += 1;
          const reason =
            error instanceof Error ? error.message : String(error);

          const failedEvent: RecurringFailedEvent = {
            recurringId: item.id,
            userId: item.userId,
            walletId: item.walletId,
            type: item.type,
            amount: item.amount.toString(),
            reason,
          };
          this.eventEmitter.emit(RECURRING_EVENTS.FAILED, failedEvent);
        }
      }

      for (const uid of affectedUsers) {
        await this.redisService.delByPattern(`cache:analytics:${uid}:*`);
      }

      return {
        date: todayStr,
        skippedByLock: false,
        processed,
        succeeded,
        failed,
      };
    } finally {
      if (releaseLockAfterRun) {
        await this.redisService.del(lockKey);
      }
    }
  }

  private async findOwnedOrThrow(userId: number, id: number) {
    const existing = await this.prisma.recurringTransaction.findFirst({
      where: { id, userId },
    });

    if (!existing) {
      throw new BusinessException(
        ErrorCode.RECURRING_TRANSACTION_NOT_FOUND,
        `Không tìm thấy lịch giao dịch định kỳ với id ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }

    return existing;
  }

  private async validateWalletAndCategory(
    userId: number,
    walletId: number,
    categoryId: number,
    type: TransactionType,
  ): Promise<void> {
    const wallet = await this.prisma.wallet.findFirst({
      where: { id: walletId, userId, deletedAt: null },
      select: { id: true },
    });

    if (!wallet) {
      throw new BusinessException(
        ErrorCode.WALLET_NOT_FOUND,
        `Không tìm thấy ví với id ${walletId}`,
        HttpStatus.NOT_FOUND,
      );
    }

    const category = await this.prisma.category.findFirst({
      where: {
        id: categoryId,
        deletedAt: null,
        OR: [{ userId: null }, { userId }],
      },
      select: { id: true, name: true, type: true },
    });

    if (!category) {
      throw new BusinessException(
        ErrorCode.CATEGORY_NOT_FOUND,
        `Không tìm thấy danh mục với id ${categoryId}`,
        HttpStatus.NOT_FOUND,
      );
    }

    if (category.type !== type) {
      throw new BusinessException(
        ErrorCode.CATEGORY_TYPE_MISMATCH,
        `Danh mục "${category.name}" có loại ${category.type}, không khớp với giao dịch ${type}`,
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  private toDateOnly(raw: string): Date {
    return new Date(`${raw.slice(0, 10)}T00:00:00.000Z`);
  }

  private advanceDate(date: Date, frequency: RecurringFrequency): Date {
    const year = date.getUTCFullYear();
    const month = date.getUTCMonth();
    const day = date.getUTCDate();

    switch (frequency) {
      case RecurringFrequency.DAILY:
        return new Date(Date.UTC(year, month, day + 1));
      case RecurringFrequency.WEEKLY:
        return new Date(Date.UTC(year, month, day + 7));
      case RecurringFrequency.MONTHLY: {
        const targetMonth = month + 1;
        const lastDayOfTargetMonth = new Date(
          Date.UTC(year, targetMonth + 1, 0),
        ).getUTCDate();
        return new Date(
          Date.UTC(year, targetMonth, Math.min(day, lastDayOfTargetMonth)),
        );
      }
      case RecurringFrequency.YEARLY: {
        const lastDayOfMonth = new Date(
          Date.UTC(year + 1, month + 1, 0),
        ).getUTCDate();
        return new Date(
          Date.UTC(year + 1, month, Math.min(day, lastDayOfMonth)),
        );
      }
    }
  }
}
