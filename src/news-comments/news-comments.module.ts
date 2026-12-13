import { Module } from '@nestjs/common';
import { PrismaModule } from 'prisma/prisma.module';
import { NotifyModule } from 'src/notify/notify.module';
import {
  NewsCommentsController,
  ProductCommentsController,
} from './news-comments.controller';
import { NewsCommentsService } from './news-comments.service';
import { NewsIndex } from './news-index';
import { CommentMail } from './comment-mail';

@Module({
  imports: [PrismaModule, NotifyModule],
  controllers: [NewsCommentsController, ProductCommentsController],
  providers: [NewsCommentsService, NewsIndex, CommentMail],
})
export class NewsCommentsModule {}
