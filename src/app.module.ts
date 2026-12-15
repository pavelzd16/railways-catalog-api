import { Module } from '@nestjs/common';
import { DeliveryGameModule } from './delivery-game/delivery-game.module';
import { FileModule } from './file/file.module';
import { ProductCategoryModule } from './product-category/product-category.module';
import { ProductSubcategoryModule } from './product-subcategory/product-subcategory.module';
import { ProductModule } from './product/product.module';
import { RequestModule } from './request/request.module';
import { ServiceModule } from './service/service.module';
import { OrderModule } from './order/order.module';
import { StatsModule } from './stats/stats.module';
import { AuthModule } from './auth/auth.module';
import { SeoModule } from './seo/seo.module';
import { ChatModule } from './chat/chat.module';
import { ArticleModule } from './article/article.module';
import { NormativModule } from './normativ/normativ.module';
import { NewsCommentsModule } from './news-comments/news-comments.module';
import { SuppliesModule } from './supplies/supplies.module';

@Module({
  imports: [
    DeliveryGameModule,
    ProductModule,
    ProductCategoryModule,
    ProductSubcategoryModule,
    FileModule,
    ServiceModule,
    RequestModule,
    OrderModule,
    StatsModule,
    AuthModule,
    SeoModule,
    ChatModule,
    ArticleModule,
    NormativModule,
    NewsCommentsModule,
    SuppliesModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}
