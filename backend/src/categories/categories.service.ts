import { HttpStatus, Injectable } from '@nestjs/common';
import { Category, TransactionType } from '@prisma/client';
import { BusinessException } from '../common/exceptions/business.exception.js';
import { ErrorCode } from '../common/exceptions/error-codes.enum.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateCategoryDto } from './dto/create-category.dto.js';
import { QueryCategoryDto } from './dto/query-category.dto.js';
import { UpdateCategoryDto } from './dto/update-category.dto.js';

export interface CategoryTreeNode extends Category {
  isSystem: boolean;
  children: CategoryTreeNode[];
}

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAllTree(
    userId: number,
    query: QueryCategoryDto,
  ): Promise<CategoryTreeNode[]> {
    const categories = await this.prisma.category.findMany({
      where: {
        deletedAt: null,
        OR: [{ userId: null }, { userId }],
        ...(query.type ? { type: query.type } : {}),
      },
      orderBy: [{ id: 'asc' }],
    });

    const nodeMap = new Map<number, CategoryTreeNode>();
    for (const category of categories) {
      nodeMap.set(category.id, {
        ...category,
        isSystem: category.userId === null,
        children: [],
      });
    }

    const roots: CategoryTreeNode[] = [];
    for (const node of nodeMap.values()) {
      if (node.parentId !== null) {
        const parentNode = nodeMap.get(node.parentId);
        if (parentNode) {
          parentNode.children.push(node);
          continue;
        }
      }
      roots.push(node);
    }

    return roots;
  }

  async create(userId: number, dto: CreateCategoryDto): Promise<Category> {
    if (dto.parentId !== undefined) {
      await this.validateParentCategory(userId, dto.parentId, dto.type);
    }

    return this.prisma.category.create({
      data: {
        userId,
        parentId: dto.parentId ?? null,
        name: dto.name.trim(),
        type: dto.type,
        icon: dto.icon,
        color: dto.color,
      },
    });
  }

  async update(
    userId: number,
    id: number,
    dto: UpdateCategoryDto,
  ): Promise<Category> {
    const existing = await this.findMutableCategory(userId, id);

    if (dto.parentId !== undefined && dto.parentId !== null) {
      if (dto.parentId === id) {
        throw new BusinessException(
          ErrorCode.INVALID_PARENT_CATEGORY,
          'Danh mục không thể là danh mục cha của chính nó',
          HttpStatus.BAD_REQUEST,
        );
      }
      await this.validateParentCategory(userId, dto.parentId, existing.type);
    }

    return this.prisma.category.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.parentId !== undefined ? { parentId: dto.parentId } : {}),
        ...(dto.icon !== undefined ? { icon: dto.icon } : {}),
        ...(dto.color !== undefined ? { color: dto.color } : {}),
      },
    });
  }

  async remove(
    userId: number,
    id: number,
  ): Promise<{ id: number; deletedAt: Date }> {
    await this.findMutableCategory(userId, id);

    const deletedAt = new Date();
    await this.prisma.category.update({
      where: { id },
      data: { deletedAt },
    });

    return { id, deletedAt };
  }

  private async findMutableCategory(
    userId: number,
    id: number,
  ): Promise<Category> {
    const category = await this.prisma.category.findFirst({
      where: {
        id,
        deletedAt: null,
      },
    });

    if (!category) {
      throw new BusinessException(
        ErrorCode.CATEGORY_NOT_FOUND,
        `Không tìm thấy danh mục với id ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }

    if (category.userId === null) {
      throw new BusinessException(
        ErrorCode.SYSTEM_CATEGORY_READONLY,
        'Không thể chỉnh sửa hoặc xóa danh mục mặc định của hệ thống',
        HttpStatus.FORBIDDEN,
      );
    }

    if (category.userId !== userId) {
      throw new BusinessException(
        ErrorCode.CATEGORY_NOT_FOUND,
        `Không tìm thấy danh mục với id ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }

    return category;
  }

  private async validateParentCategory(
    userId: number,
    parentId: number,
    expectedType: TransactionType,
  ): Promise<void> {
    const parent = await this.prisma.category.findFirst({
      where: {
        id: parentId,
        deletedAt: null,
        OR: [{ userId: null }, { userId }],
      },
    });

    if (!parent || parent.type !== expectedType) {
      throw new BusinessException(
        ErrorCode.INVALID_PARENT_CATEGORY,
        `Danh mục cha ${parentId} không tồn tại hoặc không cùng loại ${expectedType}`,
        HttpStatus.BAD_REQUEST,
      );
    }
  }
}
