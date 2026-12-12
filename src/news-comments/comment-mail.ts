import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaService } from 'prisma/prisma.service';
import { NotifyService } from 'src/notify/notify.service';

@Injectable()
export class CommentMail implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CommentMail.name);
  private timer?: ReturnType<typeof setInterval>;
  private busy = false;

  constructor(
    private readonly db: PrismaService,
    private readonly notify: NotifyService,
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.flush(), 15000);
    this.timer.unref();
    void this.flush();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  // Сама запись — очередь писем. Перенос срока до отправки даёт одному
  // обработчику две минуты на SMTP, при перезапуске запись снова доступна.
  async flush() {
    if (this.busy) return;
    this.busy = true;
    try {
      const due = { mailDueAt: { lte: new Date() } };
      const comments = await this.db.newsComment.findMany({
        where: due,
        take: 10,
        orderBy: { mailDueAt: 'asc' },
      });
      for (const row of comments) {
        const claim = await this.db.newsComment.updateMany({
          where: { id: row.id, ...due },
          data: {
            mailDueAt: new Date(Date.now() + 120000),
            mailAttempts: { increment: 1 },
          },
        });
        if (!claim.count) continue;
        const delivered = await this.notify.newsCommentCreated(row);
        const retry = Math.min(
          3600000,
          30000 * 2 ** Math.min(row.mailAttempts, 7),
        );
        await this.db.newsComment.update({
          where: { id: row.id },
          data: delivered
            ? { mailSentAt: new Date(), mailDueAt: null }
            : { mailDueAt: new Date(Date.now() + retry) },
        });
      }
    } catch {
      this.logger.error('Не удалось обработать уведомления о комментариях');
    } finally {
      this.busy = false;
    }
  }
}
