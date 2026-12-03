import { Module } from '@nestjs/common';
import { RecurringNotificationListener } from './listeners/recurring-notification.listener.js';
import { RecurringController } from './recurring.controller.js';
import { RecurringService } from './recurring.service.js';

@Module({
  controllers: [RecurringController],
  providers: [RecurringService, RecurringNotificationListener],
  exports: [RecurringService],
})
export class RecurringModule {}
