import { Body, Controller, Get, Header, Ip, Post } from '@nestjs/common';
import { DeliveryGameService } from './delivery-game.service';

@Controller('delivery-game')
export class DeliveryGameController {
  constructor(private readonly game: DeliveryGameService) {}

  @Get('records')
  @Header('Cache-Control', 'no-store')
  records() {
    return this.game.records();
  }

  @Post('start')
  @Header('Cache-Control', 'no-store')
  start(@Ip() ip: string, @Body() body: unknown) {
    return this.game.start(ip, body);
  }

  @Post('progress')
  progress(@Ip() ip: string, @Body() body: unknown) {
    return this.game.progress(ip, body);
  }

  @Post('finish')
  finish(@Ip() ip: string, @Body() body: unknown) {
    return this.game.finish(ip, body);
  }

  @Post('save')
  save(@Ip() ip: string, @Body() body: unknown) {
    return this.game.save(ip, body);
  }
}
