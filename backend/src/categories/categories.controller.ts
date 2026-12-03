import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { CategoriesService } from './categories.service.js';
import { CreateCategoryDto } from './dto/create-category.dto.js';
import { QueryCategoryDto } from './dto/query-category.dto.js';
import { UpdateCategoryDto } from './dto/update-category.dto.js';

// TODO(Chặng 3): replace with @CurrentUser()
const DEMO_USER_ID = 1;

@Controller('categories')
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  @Get()
  findAll(@Query() query: QueryCategoryDto) {
    // TODO(Chặng 3): replace with @CurrentUser()
    return this.categoriesService.findAllTree(DEMO_USER_ID, query);
  }

  @Post()
  create(@Body() dto: CreateCategoryDto) {
    // TODO(Chặng 3): replace with @CurrentUser()
    return this.categoriesService.create(DEMO_USER_ID, dto);
  }

  @Put(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateCategoryDto,
  ) {
    // TODO(Chặng 3): replace with @CurrentUser()
    return this.categoriesService.update(DEMO_USER_ID, id, dto);
  }

  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    // TODO(Chặng 3): replace with @CurrentUser()
    return this.categoriesService.remove(DEMO_USER_ID, id);
  }
}
