import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { AnalyticsService } from './analytics.service.js';
import {
  ByCategoryQueryDto,
  CashflowQueryDto,
  SummaryQueryDto,
} from './dto/analytics-query.dto.js';

@ApiTags('Analytics')
@ApiBearerAuth()
@Controller('analytics')
@UseGuards(JwtAuthGuard)
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get('summary')
  getSummary(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: SummaryQueryDto,
  ) {
    return this.analyticsService.getSummary(user.id, query);
  }

  @Get('by-category')
  getByCategory(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ByCategoryQueryDto,
  ) {
    return this.analyticsService.getByCategory(user.id, query);
  }

  @Get('cashflow')
  getCashflow(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: CashflowQueryDto,
  ) {
    return this.analyticsService.getCashflow(user.id, query);
  }
}
