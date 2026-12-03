import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma, TransactionType } from '@prisma/client';
import ExcelJS from 'exceljs';
import { BusinessException } from '../../common/exceptions/business.exception.js';
import { ErrorCode } from '../../common/exceptions/error-codes.enum.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { RedisService } from '../../redis/redis.service.js';
import { ExportTransactionDto } from './dto/export-transaction.dto.js';

interface ParsedCsvRow {
  lineNumber: number;
  transactionDate: Date;
  type: TransactionType;
  amount: Prisma.Decimal;
  walletId: number;
  categoryId: number;
  note: string | null;
}

@Injectable()
export class ImportExportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redisService: RedisService,
  ) {}

  async exportTransactions(
    userId: number,
    query: ExportTransactionDto,
  ): Promise<{ buffer: Buffer; contentType: string; fileName: string }> {
    const format = query.format ?? 'xlsx';

    const where: Prisma.TransactionWhereInput = {
      userId,
      deletedAt: null,
      ...(query.walletId !== undefined ? { walletId: query.walletId } : {}),
      ...(query.categoryId !== undefined
        ? { categoryId: query.categoryId }
        : {}),
    };

    if (query.fromDate || query.toDate) {
      where.transactionDate = {
        ...(query.fromDate
          ? {
              gte: /^\d{4}-\d{2}-\d{2}$/.test(query.fromDate)
                ? new Date(`${query.fromDate}T00:00:00.000+07:00`)
                : new Date(query.fromDate),
            }
          : {}),
        ...(query.toDate
          ? {
              lte: /^\d{4}-\d{2}-\d{2}$/.test(query.toDate)
                ? new Date(`${query.toDate}T23:59:59.999+07:00`)
                : new Date(query.toDate),
            }
          : {}),
      };
    }

    const transactions = await this.prisma.transaction.findMany({
      where,
      include: {
        wallet: { select: { name: true } },
        category: { select: { name: true } },
      },
      orderBy: [{ transactionDate: 'desc' }, { id: 'desc' }],
    });

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Personal Finance Webapp';
    workbook.created = new Date();

    const sheet = workbook.addWorksheet('Transactions');
    sheet.columns = [
      { header: 'Ngày giao dịch', key: 'transactionDate', width: 22 },
      { header: 'Loại', key: 'type', width: 12 },
      { header: 'Danh mục', key: 'category', width: 24 },
      { header: 'Ví', key: 'wallet', width: 22 },
      { header: 'Số tiền', key: 'amount', width: 18 },
      { header: 'Ghi chú', key: 'note', width: 35 },
    ];

    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true };
    headerRow.alignment = { vertical: 'middle', horizontal: 'center' };

    for (const tx of transactions) {
      const formattedDate = new Intl.DateTimeFormat('sv-SE', {
        timeZone: 'Asia/Ho_Chi_Minh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }).format(tx.transactionDate);

      sheet.addRow({
        transactionDate: formattedDate,
        type: tx.type,
        category: tx.category.name,
        wallet: tx.wallet.name,
        amount: Number(tx.amount.toFixed(2)),
        note: tx.note ?? '',
      });
    }

    sheet.getColumn('amount').numFmt = '#,##0.00';

    const dateStamp = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
    }).format(new Date());

    if (format === 'csv') {
      const csvRaw = await workbook.csv.writeBuffer();
      const bom = Buffer.from('\uFEFF', 'utf8');
      return {
        buffer: Buffer.concat([bom, Buffer.from(csvRaw)]),
        contentType: 'text/csv; charset=utf-8',
        fileName: `transactions_${dateStamp}.csv`,
      };
    }

    const xlsxRaw = await workbook.xlsx.writeBuffer();
    return {
      buffer: Buffer.from(xlsxRaw),
      contentType:
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      fileName: `transactions_${dateStamp}.xlsx`,
    };
  }

  async importTransactionsCsv(
    userId: number,
    fileBuffer: Buffer | undefined,
  ): Promise<{ importedCount: number }> {
    if (!fileBuffer || fileBuffer.length === 0) {
      throw new BusinessException(
        ErrorCode.VALIDATION_ERROR,
        'Vui lòng tải lên file CSV hợp lệ',
        HttpStatus.BAD_REQUEST,
      );
    }

    const content = fileBuffer
      .toString('utf8')
      .replace(/^\uFEFF/, '')
      .trim();

    if (!content) {
      throw new BusinessException(
        ErrorCode.VALIDATION_ERROR,
        'File CSV không có dữ liệu',
        HttpStatus.BAD_REQUEST,
      );
    }

    const lines = content
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);

    if (lines.length < 2) {
      throw new BusinessException(
        ErrorCode.VALIDATION_ERROR,
        'File CSV phải có dòng tiêu đề và ít nhất 1 dòng dữ liệu',
        HttpStatus.BAD_REQUEST,
      );
    }

    const expectedHeader = [
      'transactionDate',
      'type',
      'amount',
      'walletId',
      'categoryId',
      'note',
    ];
    const actualHeader = this.parseCsvLine(lines[0]).map((h) => h.trim());
    const headerValid = expectedHeader.every(
      (col, idx) => actualHeader[idx] === col,
    );

    if (!headerValid) {
      throw new BusinessException(
        ErrorCode.VALIDATION_ERROR,
        `Tiêu đề CSV phải là: ${expectedHeader.join(',')}`,
        HttpStatus.BAD_REQUEST,
      );
    }

    const parsedRows: ParsedCsvRow[] = [];

    for (let i = 1; i < lines.length; i++) {
      const lineNumber = i + 1;
      const cols = this.parseCsvLine(lines[i]);

      if (cols.length < 5) {
        throw new BusinessException(
          ErrorCode.VALIDATION_ERROR,
          `Dòng ${lineNumber}: thiếu cột dữ liệu bắt buộc`,
          HttpStatus.BAD_REQUEST,
        );
      }

      const [rawDate, rawType, rawAmount, rawWalletId, rawCategoryId, rawNote] =
        cols.map((c) => c.trim());

      const parsedDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
        ? new Date(`${rawDate}T00:00:00.000+07:00`)
        : new Date(rawDate);

      if (Number.isNaN(parsedDate.getTime())) {
        throw new BusinessException(
          ErrorCode.VALIDATION_ERROR,
          `Dòng ${lineNumber}: transactionDate "${rawDate}" không hợp lệ`,
          HttpStatus.BAD_REQUEST,
        );
      }

      if (
        rawType !== TransactionType.INCOME &&
        rawType !== TransactionType.EXPENSE
      ) {
        throw new BusinessException(
          ErrorCode.VALIDATION_ERROR,
          `Dòng ${lineNumber}: type phải là INCOME hoặc EXPENSE`,
          HttpStatus.BAD_REQUEST,
        );
      }

      if (!/^\d+(\.\d{1,2})?$/.test(rawAmount)) {
        throw new BusinessException(
          ErrorCode.VALIDATION_ERROR,
          `Dòng ${lineNumber}: amount "${rawAmount}" không hợp lệ`,
          HttpStatus.BAD_REQUEST,
        );
      }

      const amount = new Prisma.Decimal(rawAmount);
      if (!amount.gt(new Prisma.Decimal(0))) {
        throw new BusinessException(
          ErrorCode.VALIDATION_ERROR,
          `Dòng ${lineNumber}: amount phải lớn hơn 0`,
          HttpStatus.BAD_REQUEST,
        );
      }

      const walletId = Number(rawWalletId);
      const categoryId = Number(rawCategoryId);

      if (!Number.isInteger(walletId) || walletId < 1) {
        throw new BusinessException(
          ErrorCode.VALIDATION_ERROR,
          `Dòng ${lineNumber}: walletId "${rawWalletId}" không hợp lệ`,
          HttpStatus.BAD_REQUEST,
        );
      }

      if (!Number.isInteger(categoryId) || categoryId < 1) {
        throw new BusinessException(
          ErrorCode.VALIDATION_ERROR,
          `Dòng ${lineNumber}: categoryId "${rawCategoryId}" không hợp lệ`,
          HttpStatus.BAD_REQUEST,
        );
      }

      parsedRows.push({
        lineNumber,
        transactionDate: parsedDate,
        type: rawType,
        amount,
        walletId,
        categoryId,
        note: rawNote && rawNote.length > 0 ? rawNote : null,
      });
    }

    const importedCount = await this.prisma.$transaction(async (tx) => {
      const walletIds = Array.from(new Set(parsedRows.map((r) => r.walletId)));
      const categoryIds = Array.from(
        new Set(parsedRows.map((r) => r.categoryId)),
      );

      const [wallets, categories] = await Promise.all([
        tx.wallet.findMany({
          where: { id: { in: walletIds }, userId, deletedAt: null },
        }),
        tx.category.findMany({
          where: {
            id: { in: categoryIds },
            deletedAt: null,
            OR: [{ userId: null }, { userId }],
          },
        }),
      ]);

      const balanceMap = new Map<number, Prisma.Decimal>(
        wallets.map((w) => [w.id, w.balance]),
      );
      const categoryMap = new Map(categories.map((c) => [c.id, c]));

      for (const row of parsedRows) {
        const currentBalance = balanceMap.get(row.walletId);
        if (currentBalance === undefined) {
          throw new BusinessException(
            ErrorCode.WALLET_NOT_FOUND,
            `Dòng ${row.lineNumber}: không tìm thấy ví id ${row.walletId}`,
            HttpStatus.BAD_REQUEST,
          );
        }

        const category = categoryMap.get(row.categoryId);
        if (!category) {
          throw new BusinessException(
            ErrorCode.CATEGORY_NOT_FOUND,
            `Dòng ${row.lineNumber}: không tìm thấy danh mục id ${row.categoryId}`,
            HttpStatus.BAD_REQUEST,
          );
        }

        if (category.type !== row.type) {
          throw new BusinessException(
            ErrorCode.CATEGORY_TYPE_MISMATCH,
            `Dòng ${row.lineNumber}: danh mục "${category.name}" không khớp loại ${row.type}`,
            HttpStatus.BAD_REQUEST,
          );
        }

        if (row.type === TransactionType.INCOME) {
          balanceMap.set(row.walletId, currentBalance.plus(row.amount));
        } else {
          if (!currentBalance.gte(row.amount)) {
            throw new BusinessException(
              ErrorCode.INSUFFICIENT_BALANCE,
              `Dòng ${row.lineNumber}: số dư ví id ${row.walletId} không đủ`,
              HttpStatus.BAD_REQUEST,
            );
          }
          balanceMap.set(row.walletId, currentBalance.minus(row.amount));
        }
      }

      for (const [walletId, nextBalance] of balanceMap.entries()) {
        await tx.wallet.update({
          where: { id: walletId },
          data: { balance: nextBalance },
        });
      }

      await tx.transaction.createMany({
        data: parsedRows.map((row) => ({
          userId,
          walletId: row.walletId,
          categoryId: row.categoryId,
          type: row.type,
          amount: row.amount,
          note: row.note,
          transactionDate: row.transactionDate,
        })),
      });

      return parsedRows.length;
    });

    await this.redisService.delByPattern(`cache:analytics:${userId}:*`);

    return { importedCount };
  }

  private parseCsvLine(line: string): string[] {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        result.push(current);
        current = '';
      } else {
        current += ch;
      }
    }

    result.push(current);
    return result;
  }
}
