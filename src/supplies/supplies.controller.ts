import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { SuppliesService } from './supplies.service';
import { SupplyDto, UpdateSupplyDto } from './supply.dto';

@Controller('supplies')
export class SuppliesController {
  constructor(private readonly supplies: SuppliesService) {}

  @Get()
  published() {
    return this.supplies.published();
  }

  @Get('admin')
  @Header('Cache-Control', 'no-store')
  @UseGuards(JwtAuthGuard)
  admin() {
    return this.supplies.admin();
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  create(@Body() dto: SupplyDto) {
    return this.supplies.create(dto);
  }

  @Put(':id')
  @UseGuards(JwtAuthGuard)
  update(@Param('id') id: string, @Body() dto: UpdateSupplyDto) {
    return this.supplies.update(id, dto);
  }
}
