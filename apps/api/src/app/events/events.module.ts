import { Global, Module } from '@nestjs/common';
import { EventsService } from './events.service';

// journal of the tree (#100), used by the status check, the program and the admin
@Global()
@Module({
  providers: [EventsService],
  exports: [EventsService],
})
export class EventsModule {}
