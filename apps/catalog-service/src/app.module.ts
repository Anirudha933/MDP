import { Module, Controller, Get } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ItemsModule } from './items/items.module';

@Controller()
export class AppController {
  @Get('health')
  getHealth() {
    return {
      status: 'OK',
      timestamp: new Date().toISOString(),
      service: 'catalog-service',
    };
  }
}

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'postgres',
      url: process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/orderflow_catalog',
      autoLoadEntities: true,
      synchronize: true, // Only for local development; must be disabled in staging/production
    }),
    ItemsModule,
  ],
  controllers: [AppController],
})
export class AppModule {}
