import { Module, Controller, Get } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PaymentsModule } from './payments/payments.module';

@Controller()
export class AppController {
  @Get('health')
  getHealth() {
    return {
      status: 'OK',
      timestamp: new Date().toISOString(),
      service: 'payment-service',
    };
  }
}

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'postgres',
      url: process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/orderflow_payment',
      autoLoadEntities: true,
      synchronize: true, // Only for local development; must be disabled in staging/production
    }),
    PaymentsModule,
  ],
  controllers: [AppController],
})
export class AppModule {}
