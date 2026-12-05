import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { LedsModule } from '../leds/leds.module';
import { StatusModule } from '../status/status.module';
import { RemoteController } from './remote.controller';

@Module({
  controllers: [RemoteController],
  imports: [LedsModule, StatusModule, ConfigModule],
})
export class RemoteModule {}
