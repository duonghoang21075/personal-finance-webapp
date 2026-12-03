import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import {
  RECURRING_EVENTS,
  type RecurringExecutedEvent,
  type RecurringFailedEvent,
} from '../events/recurring.events.js';

@Injectable()
export class RecurringNotificationListener {
  private readonly logger = new Logger(RecurringNotificationListener.name);

  @OnEvent(RECURRING_EVENTS.EXECUTED)
  handleRecurringExecuted(payload: RecurringExecutedEvent): void {
    this.logger.log(
      JSON.stringify({
        event: RECURRING_EVENTS.EXECUTED,
        recurringId: payload.recurringId,
        transactionId: payload.transactionId,
        userId: payload.userId,
        walletId: payload.walletId,
        type: payload.type,
        amount: payload.amount,
        nextRunDate: payload.nextRunDate,
        isActive: payload.isActive,
      }),
    );
  }

  @OnEvent(RECURRING_EVENTS.FAILED)
  handleRecurringFailed(payload: RecurringFailedEvent): void {
    this.logger.warn(
      JSON.stringify({
        event: RECURRING_EVENTS.FAILED,
        recurringId: payload.recurringId,
        userId: payload.userId,
        walletId: payload.walletId,
        type: payload.type,
        amount: payload.amount,
        reason: payload.reason,
      }),
    );
  }
}
