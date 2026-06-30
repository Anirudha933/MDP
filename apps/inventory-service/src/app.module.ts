import { Module, Controller, Get } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InventoryModule } from './inventory/inventory.module';

@Controller()
export class AppController {
  @Get('health')
  getHealth() {
    return {
      status: 'OK',
      timestamp: new Date().toISOString(),
      service: 'inventory-service',
    };
  }
}

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'postgres',
      url: process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/orderflow_inventory',
      autoLoadEntities: true,
      synchronize: true, // Only for local development; must be disabled in staging/production
    }),
    InventoryModule,
  ],
  controllers: [AppController],
})
export class AppModule {}
