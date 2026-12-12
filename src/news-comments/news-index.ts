import {
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { getSiteUrl } from 'src/seo/site-url';

// Заголовки и адреса публикуются вместе с витриной. У посетителя их не запрашиваем.
@Injectable()
export class NewsIndex {
  private cache?: Promise<Map<string, string>>;
  private until = 0;

  async title(slug: string): Promise<string> {
    if (!this.cache || Date.now() >= this.until) {
      this.until = Date.now() + 60_000;
      this.cache = this.load().catch(() => {
        this.until = Date.now() + 5000;
        throw new ServiceUnavailableException(
          'Не удалось проверить публикацию. Попробуйте позже.',
        );
      });
    }
    const title = (await this.cache).get(slug);
    if (!title) throw new NotFoundException('Новость не найдена');
    return title;
  }

  private async load() {
    const response = await fetch(getSiteUrl() + '/novosti-index', {
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) throw Error();
    const data: unknown = await response.json();
    if (!Array.isArray(data) || !data.length) throw Error();
    const index = new Map<string, string>();
    for (const item of data as { slug: string; title: string }[]) {
      if (
        typeof item.slug !== 'string' ||
        typeof item.title !== 'string' ||
        !item.title.trim()
      )
        throw Error();
      index.set(item.slug, item.title);
    }
    return index;
  }
}
