import { Module } from '@nestjs/common';
import { PrismaModule } from 'prisma/prisma.module';
import { DeliveryGameController } from './delivery-game.controller';
import { DeliveryGameService } from './delivery-game.service';

@Module({
  imports: [PrismaModule],
  controllers: [DeliveryGameController],
  providers: [DeliveryGameService],
})
export class DeliveryGameModule {}
