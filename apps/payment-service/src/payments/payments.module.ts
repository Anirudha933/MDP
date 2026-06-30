import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { PaymentRecord } from './payment.entity';
import { RabbitMQModule } from '@orderflow/common';

@Module({
  imports: [
    TypeOrmModule.forFeature([PaymentRecord]),
    RabbitMQModule,
  ],
  controllers: [PaymentsController],
  providers: [PaymentsService],
})
export class PaymentsModule {}
