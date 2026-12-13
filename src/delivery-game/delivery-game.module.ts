import { Module } from '@nestjs/common';
import { PrismaModule } from 'prisma/prisma.module';
import { DeliveryGameController } from './delivery-game.controller';
import { DeliveryGameService } from './delivery-game.service';
import { PlayerPinService } from './player-pin.service';

@Module({
  imports: [PrismaModule],
  controllers: [DeliveryGameController],
  providers: [DeliveryGameService, PlayerPinService],
})
export class DeliveryGameModule {}
