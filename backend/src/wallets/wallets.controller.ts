import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
} from '@nestjs/common';
import { CreateWalletDto } from './dto/create-wallet.dto.js';
import { UpdateWalletDto } from './dto/update-wallet.dto.js';
import { WalletsService } from './wallets.service.js';

// TODO(Chặng 3): replace with @CurrentUser()
const DEMO_USER_ID = 1;

@Controller('wallets')
export class WalletsController {
  constructor(private readonly walletsService: WalletsService) {}

  @Post()
  create(@Body() dto: CreateWalletDto) {
    // TODO(Chặng 3): replace with @CurrentUser()
    return this.walletsService.create(DEMO_USER_ID, dto);
  }

  @Get()
  findAll() {
    // TODO(Chặng 3): replace with @CurrentUser()
    return this.walletsService.findAll(DEMO_USER_ID);
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    // TODO(Chặng 3): replace with @CurrentUser()
    return this.walletsService.findOne(DEMO_USER_ID, id);
  }

  @Put(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateWalletDto,
  ) {
    // TODO(Chặng 3): replace with @CurrentUser()
    return this.walletsService.update(DEMO_USER_ID, id, dto);
  }

  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    // TODO(Chặng 3): replace with @CurrentUser()
    return this.walletsService.remove(DEMO_USER_ID, id);
  }
}
