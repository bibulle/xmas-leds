import { Module } from '@nestjs/common';

import { ScheduleModule } from '@nestjs/schedule';
import { AnimationModule } from './animation/animation.module';
import { AppController } from './app.controller';
import { GeometryModule } from './geometry/geometry.module';
import { ImageModule } from './image/image.module';
import { LedsModule } from './leds/leds.module';
import { ProgramModule } from './program/program.module';
import { AdminModule } from './admin/admin.module';
import { RemoteModule } from './remote/remote.module';
import { EventsModule } from './events/events.module';

@Module({
  imports: [ScheduleModule.forRoot(), EventsModule, ImageModule, LedsModule, GeometryModule, AnimationModule, ProgramModule, AdminModule, RemoteModule],
  controllers: [AppController],
  providers: [],
})
export class AppModule {}
