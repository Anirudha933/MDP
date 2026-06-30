import { Injectable, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { NotificationRecord } from './notification.entity';
import {
  RabbitMQService,
  EventEnvelope,
  NotificationRequestedPayload,
  OrderFlowLogger,
} from '@orderflow/common';

@Injectable()
export class NotificationsService implements OnModuleInit {
  private readonly logger = new OrderFlowLogger('NotificationsService');

  constructor(
    @InjectRepository(NotificationRecord)
    private readonly notificationRepository: Repository<NotificationRecord>,
    private readonly rabbitmqService: RabbitMQService,
  ) {}

  async onModuleInit() {
    // 1. Seed database
    const count = await this.notificationRepository.count();
    if (count === 0) {
      await this.notificationRepository.save([
        {
          id: 'notif_1',
          recipient: 'user@example.com',
          channel: 'email',
          subject: 'Welcome to OrderFlow Cloud!',
          body: 'Thank you for registering. We are excited to have you!',
          status: 'sent',
          createdAt: new Date(Date.now() - 3600000),
        },
        {
          id: 'notif_2',
          recipient: 'user@example.com',
          channel: 'email',
          subject: 'Order Confirmation - order_1',
          body: 'Your order order_1 has been successfully placed.',
          status: 'sent',
          createdAt: new Date(),
        },
      ]);
      this.logger.log('Seeded default notifications.');
    }

    // 2. Subscribe to notification.requested
    await this.rabbitmqService.subscribe(
      'notification.send-dispatcher',
      'notification.requested',
      async (envelope: EventEnvelope<NotificationRequestedPayload>) => {
        await this.handleNotificationRequested(envelope);
      }
    );
  }

  async findAll(): Promise<NotificationRecord[]> {
    return this.notificationRepository.find();
  }

  private async handleNotificationRequested(envelope: EventEnvelope<NotificationRequestedPayload>) {
    const payload = envelope.payload;

    // Idempotency: check if notification already exists by eventId
    const existingById = await this.notificationRepository.findOne({
      where: { id: envelope.eventId },
    });
    if (existingById) {
      this.logger.log(`NotificationRequested: Duplicate notification event ID ${envelope.eventId} ignored.`);
      return;
    }

    // Also prevent duplicates based on recipient, subject, and body if appropriate
    const existingDuplicate = await this.notificationRepository.findOne({
      where: {
        recipient: payload.recipient,
        subject: payload.subject,
        body: payload.body,
      },
    });
    if (existingDuplicate) {
      this.logger.log(`NotificationRequested: Duplicate notification details for "${payload.subject}" to ${payload.recipient} ignored.`);
      return;
    }

    this.logger.log(`NotificationRequested: Storing notification for user ${payload.userId} (Subject: "${payload.subject}").`);

    const newNotification = this.notificationRepository.create({
      id: envelope.eventId,
      recipient: payload.recipient,
      channel: payload.channel,
      subject: payload.subject,
      body: payload.body,
      status: 'sent',
    });

    await this.notificationRepository.save(newNotification);
    this.logger.log(`NotificationRequested: Saved notification successfully.`);
  }
}
