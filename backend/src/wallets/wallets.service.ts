import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma, Wallet } from '@prisma/client';
import { BusinessException } from '../common/exceptions/business.exception.js';
import { ErrorCode } from '../common/exceptions/error-codes.enum.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateWalletDto } from './dto/create-wallet.dto.js';
import { UpdateWalletDto } from './dto/update-wallet.dto.js';

@Injectable()
export class WalletsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: number, dto: CreateWalletDto): Promise<Wallet> {
    const initialBalance = new Prisma.Decimal(
      (dto.initialBalance ?? 0).toString(),
    );

    return this.prisma.wallet.create({
      data: {
        userId,
        name: dto.name.trim(),
        type: dto.type,
        initialBalance,
        balance: initialBalance,
      },
    });
  }

  async findAll(userId: number): Promise<Wallet[]> {
    return this.prisma.wallet.findMany({
      where: {
        userId,
        deletedAt: null,
      },
      orderBy: {
        id: 'asc',
      },
    });
  }

  async findOne(userId: number, id: number): Promise<Wallet> {
    const wallet = await this.prisma.wallet.findFirst({
      where: {
        id,
        userId,
        deletedAt: null,
      },
    });

    if (!wallet) {
      throw new BusinessException(
        ErrorCode.WALLET_NOT_FOUND,
        `Không tìm thấy ví với id ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }

    return wallet;
  }

  async update(
    userId: number,
    id: number,
    dto: UpdateWalletDto,
  ): Promise<Wallet> {
    await this.findOne(userId, id);

    return this.prisma.wallet.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.type !== undefined ? { type: dto.type } : {}),
        ...(dto.isArchived !== undefined ? { isArchived: dto.isArchived } : {}),
      },
    });
  }

  async remove(userId: number, id: number): Promise<{ id: number; deletedAt: Date }> {
    await this.findOne(userId, id);

    const deletedAt = new Date();
    await this.prisma.wallet.update({
      where: { id },
      data: { deletedAt },
    });

    return { id, deletedAt };
  }
}
