import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { BusinessException } from '../../common/exceptions/business.exception.js';
import { ErrorCode } from '../../common/exceptions/error-codes.enum.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { RedisService } from '../../redis/redis.service.js';
import { CreateTransferDto } from './dto/create-transfer.dto.js';
import { QueryTransferDto } from './dto/query-transfer.dto.js';

const IDEMPOTENCY_TTL_SECONDS = 24 * 60 * 60; // 24 hours

@Injectable()
export class TransfersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redisService: RedisService,
  ) {}

  async create(
    userId: number,
    dto: CreateTransferDto,
    idempotencyKey?: string,
  ) {
    if (dto.fromWalletId === dto.toWalletId) {
      throw new BusinessException(
        ErrorCode.INVALID_TRANSFER,
        'Ví nguồn và ví đích không được trùng nhau',
        HttpStatus.BAD_REQUEST,
      );
    }

    const trimmedKey = idempotencyKey?.trim();
    const redisKey = trimmedKey
      ? `idem:transfer:${userId}:${trimmedKey}`
      : null;

    if (redisKey) {
      const cached = await this.redisService.get(redisKey);
      if (cached) {
        return JSON.parse(cached) as unknown;
      }
    }

    const amount = new Prisma.Decimal(dto.amount.toString());
    const fee = new Prisma.Decimal((dto.fee ?? 0).toString());
    const totalDebit = amount.plus(fee);
    const transferDate = dto.transferDate
      ? new Date(dto.transferDate)
      : new Date();

    const transfer = await this.prisma.$transaction(async (tx) => {
      const fromWallet = await tx.wallet.findFirst({
        where: {
          id: dto.fromWalletId,
          userId,
          deletedAt: null,
        },
      });

      if (!fromWallet) {
        throw new BusinessException(
          ErrorCode.WALLET_NOT_FOUND,
          `Không tìm thấy ví nguồn với id ${dto.fromWalletId}`,
          HttpStatus.NOT_FOUND,
        );
      }

      const toWallet = await tx.wallet.findFirst({
        where: {
          id: dto.toWalletId,
          userId,
          deletedAt: null,
        },
      });

      if (!toWallet) {
        throw new BusinessException(
          ErrorCode.WALLET_NOT_FOUND,
          `Không tìm thấy ví đích với id ${dto.toWalletId}`,
          HttpStatus.NOT_FOUND,
        );
      }

      if (!fromWallet.balance.gte(totalDebit)) {
        throw new BusinessException(
          ErrorCode.INSUFFICIENT_BALANCE,
          'Số dư ví nguồn không đủ để thực hiện giao dịch chuyển tiền',
          HttpStatus.BAD_REQUEST,
        );
      }

      await tx.wallet.update({
        where: { id: fromWallet.id },
        data: { balance: fromWallet.balance.minus(totalDebit) },
      });

      await tx.wallet.update({
        where: { id: toWallet.id },
        data: { balance: toWallet.balance.plus(amount) },
      });

      return tx.transfer.create({
        data: {
          userId,
          fromWalletId: fromWallet.id,
          toWalletId: toWallet.id,
          amount,
          fee,
          note: dto.note?.trim() ?? null,
          transferDate,
        },
        include: {
          fromWallet: true,
          toWallet: true,
        },
      });
    });

    if (redisKey) {
      await this.redisService.set(
        redisKey,
        JSON.stringify(transfer),
        IDEMPOTENCY_TTL_SECONDS,
      );
    }

    await this.redisService.delByPattern(`cache:analytics:${userId}:*`);

    return transfer;
  }

  async findAll(userId: number, query: QueryTransferDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.TransferWhereInput = {
      userId,
      ...(query.walletId !== undefined
        ? {
            OR: [
              { fromWalletId: query.walletId },
              { toWalletId: query.walletId },
            ],
          }
        : {}),
    };

    if (query.fromDate || query.toDate) {
      where.transferDate = {
        ...(query.fromDate ? { gte: new Date(query.fromDate) } : {}),
        ...(query.toDate ? { lte: new Date(query.toDate) } : {}),
      };
    }

    const [items, totalItems] = await Promise.all([
      this.prisma.transfer.findMany({
        where,
        include: {
          fromWallet: true,
          toWallet: true,
        },
        orderBy: [{ transferDate: 'desc' }, { id: 'desc' }],
        skip,
        take: limit,
      }),
      this.prisma.transfer.count({ where }),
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
}
