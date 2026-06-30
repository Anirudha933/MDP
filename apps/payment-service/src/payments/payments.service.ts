import { Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ProcessPaymentDto } from './dto/process-payment.dto';
import { PaymentRecord } from './payment.entity';
import {
  RabbitMQService,
  createEventEnvelope,
  EventEnvelope,
  InventoryReservedPayload,
  PaymentCompletedPayload,
  PaymentFailedPayload,
  OrderFlowLogger,
  businessMetrics,
} from '@orderflow/common';

@Injectable()
export class PaymentsService implements OnModuleInit {
  private readonly logger = new OrderFlowLogger('PaymentsService');

  constructor(
    @InjectRepository(PaymentRecord)
    private readonly paymentRepository: Repository<PaymentRecord>,
    private readonly rabbitmqService: RabbitMQService,
  ) {}

  async onModuleInit() {
    // Subscribe to inventory.reserved
    await this.rabbitmqService.subscribe(
      'payment.inventory-reserved',
      'inventory.reserved',
      async (envelope: EventEnvelope<InventoryReservedPayload>) => {
        await this.handleInventoryReserved(envelope);
      }
    );
  }

  async findOne(id: string): Promise<PaymentRecord> {
    const record = await this.paymentRepository.findOne({ where: { paymentId: id } });
    if (!record) {
      throw new NotFoundException(`Payment record with ID ${id} not found`);
    }
    return record;
  }

  async create(dto: ProcessPaymentDto): Promise<PaymentRecord> {
    const count = await this.paymentRepository.count();
    const paymentId = `pay_${count + 1}`;

    const newPayment = this.paymentRepository.create({
      paymentId,
      orderId: dto.orderId,
      amount: dto.amount,
      currency: dto.currency,
      status: 'succeeded',
      transactionId: `ch_${Math.random().toString(36).substring(2, 10).toUpperCase()}`,
      provider: 'stripe',
    });

    return this.paymentRepository.save(newPayment);
  }

  private async handleInventoryReserved(envelope: EventEnvelope<InventoryReservedPayload>) {
    const payload = envelope.payload;

    // Idempotency: Ignore duplicate inventory.reserved if a payment record already exists for that orderId.
    const existingPayment = await this.paymentRepository.findOne({
      where: { orderId: payload.orderId },
    });
    if (existingPayment) {
      this.logger.log(`InventoryReserved: Payment for order ${payload.orderId} already processed. Ignoring duplicate event.`);
      return;
    }

    this.logger.log(`InventoryReserved: Simulating payment for order ${payload.orderId} (Amount: ${payload.totalAmount}).`);

    const count = await this.paymentRepository.count();
    const paymentId = `pay_${count + 1}`;

    // Fails deterministically when totalAmount === 999.99 or orderId contains 'fail'
    const isFailed = payload.totalAmount === 999.99 || payload.orderId.toLowerCase().includes('fail');

    if (isFailed) {
      this.logger.warn(`InventoryReserved: Simulated payment FAILED for order ${payload.orderId}.`);

      const paymentRecord = this.paymentRepository.create({
        paymentId,
        orderId: payload.orderId,
        amount: payload.totalAmount,
        currency: payload.currency,
        status: 'failed',
        transactionId: `ch_FAILED`,
        provider: 'stripe',
      });

      await this.paymentRepository.save(paymentRecord);

      // Publish payment.failed
      const paymentFailedPayload: PaymentFailedPayload = {
        orderId: payload.orderId,
        userId: payload.userId,
        paymentId,
        amount: payload.totalAmount,
        currency: payload.currency,
        reason: 'Simulated payment processing failure.',
      };
      const paymentFailedEnvelope = createEventEnvelope(
        'payment.failed',
        paymentFailedPayload,
        envelope.correlationId,
        envelope.eventId
      );
      await this.rabbitmqService.publish('payment.failed', paymentFailedEnvelope);
    } else {
      this.logger.log(`InventoryReserved: Simulated payment SUCCEEDED for order ${payload.orderId}.`);

      const transactionId = `ch_${Math.random().toString(36).substring(2, 10).toUpperCase()}`;
      const paymentRecord = this.paymentRepository.create({
        paymentId,
        orderId: payload.orderId,
        amount: payload.totalAmount,
        currency: payload.currency,
        status: 'succeeded',
        transactionId,
        provider: 'stripe',
      });

      await this.paymentRepository.save(paymentRecord);
      businessMetrics.incrementPaymentsCompleted();

      // Publish payment.completed
      const paymentCompletedPayload: PaymentCompletedPayload = {
        orderId: payload.orderId,
        userId: payload.userId,
        paymentId,
        amount: payload.totalAmount,
        currency: payload.currency,
        status: 'succeeded',
      };
      const paymentCompletedEnvelope = createEventEnvelope(
        'payment.completed',
        paymentCompletedPayload,
        envelope.correlationId,
        envelope.eventId
      );
      await this.rabbitmqService.publish('payment.completed', paymentCompletedEnvelope);
    }
  }
}
