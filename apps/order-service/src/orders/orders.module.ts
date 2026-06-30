import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';
import { Order, OrderItem } from './order.entity';
import { RabbitMQModule } from '@orderflow/common';

@Module({
  imports: [
    TypeOrmModule.forFeature([Order, OrderItem]),
    RabbitMQModule,
  ],
  controllers: [OrdersController],
  providers: [OrdersService],
})
export class OrdersModule {}
