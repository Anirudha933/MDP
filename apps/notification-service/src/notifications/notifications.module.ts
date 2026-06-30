import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { NotificationRecord } from './notification.entity';
import { RabbitMQModule } from '@orderflow/common';

@Module({
  imports: [
    TypeOrmModule.forFeature([NotificationRecord]),
    RabbitMQModule,
  ],
  controllers: [NotificationsController],
  providers: [NotificationsService],
})
export class NotificationsModule {}
