import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { NewsCommentsService } from './news-comments.service';

@Controller('news-comments')
export class NewsCommentsController {
  constructor(private readonly comments: NewsCommentsService) {}

  @Get('admin/list')
  @UseGuards(JwtAuthGuard)
  @Header('Cache-Control', 'private, no-store')
  admin(
    @Query('before') before?: string,
    @Query('status') status?: string,
    @Query('id') id?: string,
  ) {
    return this.comments.admin(before, status, id);
  }

  @Patch('admin/:id')
  @UseGuards(JwtAuthGuard)
  visibility(@Param('id') id: string, @Body() input: unknown) {
    return this.comments.visibility(id, input);
  }

  @Get(':slug')
  @Header('Cache-Control', 'no-store')
  list(@Param('slug') slug: string, @Query('before') before?: string) {
    return this.comments.list(slug, before);
  }

  @Post(':slug')
  create(
    @Param('slug') slug: string,
    @Body() input: unknown,
    @Req() req: Request,
  ) {
    return this.comments.create(
      slug,
      input,
      req.ip || req.socket.remoteAddress || 'unknown',
    );
  }
}
