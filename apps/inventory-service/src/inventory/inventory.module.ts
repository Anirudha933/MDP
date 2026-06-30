import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InventoryController } from './inventory.controller';
import { InventoryService } from './inventory.service';
import { InventoryRecord } from './inventory.entity';
import { InventoryReservation } from './reservation.entity';
import { RabbitMQModule } from '@orderflow/common';

@Module({
  imports: [
    TypeOrmModule.forFeature([InventoryRecord, InventoryReservation]),
    RabbitMQModule,
  ],
  controllers: [InventoryController],
  providers: [InventoryService],
})
export class InventoryModule {}
