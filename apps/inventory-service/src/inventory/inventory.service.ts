import { Injectable, NotFoundException, BadRequestException, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ReserveInventoryDto } from './dto/reserve-inventory.dto';
import { ReleaseInventoryDto } from './dto/release-inventory.dto';
import { InventoryRecord } from './inventory.entity';
import { InventoryReservation } from './reservation.entity';
import {
  RabbitMQService,
  createEventEnvelope,
  EventEnvelope,
  OrderCreatedPayload,
  InventoryReservedPayload,
  InventoryFailedPayload,
  PaymentCompletedPayload,
  PaymentFailedPayload,
  OrderFlowLogger,
  businessMetrics,
} from '@orderflow/common';

@Injectable()
export class InventoryService implements OnModuleInit {
  private readonly logger = new OrderFlowLogger('InventoryService');

  constructor(
    @InjectRepository(InventoryRecord)
    private readonly inventoryRepository: Repository<InventoryRecord>,
    @InjectRepository(InventoryReservation)
    private readonly reservationRepository: Repository<InventoryReservation>,
    private readonly rabbitmqService: RabbitMQService,
  ) {}

  async onModuleInit() {
    // 1. Initialize database records
    const count = await this.inventoryRepository.count();
    if (count === 0) {
      await this.inventoryRepository.save([
        {
          itemId: 'item_1',
          sku: 'ACC-MUG-001',
          available: 87,
          reserved: 3,
          total: 90,
        },
        {
          itemId: 'item_2',
          sku: 'ACC-STK-002',
          available: 150,
          reserved: 0,
          total: 150,
        },
      ]);
      this.logger.log('Seeded default inventory records.');
    }

    // 2. Subscribe to order.created
    await this.rabbitmqService.subscribe(
      'inventory.order-created',
      'order.created',
      async (envelope: EventEnvelope<OrderCreatedPayload>) => {
        await this.handleOrderCreated(envelope);
      }
    );

    // 3. Subscribe to payment.completed
    await this.rabbitmqService.subscribe(
      'inventory.payment-completed',
      'payment.completed',
      async (envelope: EventEnvelope<PaymentCompletedPayload>) => {
        await this.handlePaymentCompleted(envelope);
      }
    );

    // 4. Subscribe to payment.failed
    await this.rabbitmqService.subscribe(
      'inventory.payment-failed',
      'payment.failed',
      async (envelope: EventEnvelope<PaymentFailedPayload>) => {
        await this.handlePaymentFailed(envelope);
      }
    );
  }

  async getAvailability(itemId: string): Promise<InventoryRecord> {
    const record = await this.inventoryRepository.findOne({ where: { itemId } });
    if (!record) {
      return {
        itemId,
        sku: 'MOCK-SKU',
        available: 100,
        reserved: 0,
        total: 100,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
    }
    return record;
  }

  async reserve(dto: ReserveInventoryDto): Promise<InventoryRecord> {
    let record = await this.inventoryRepository.findOne({ where: { itemId: dto.itemId } });
    if (!record) {
      record = this.inventoryRepository.create({
        itemId: dto.itemId,
        sku: 'MOCK-SKU',
        available: 100,
        reserved: 0,
        total: 100,
      });
    }

    if (record.available < dto.quantity) {
      throw new BadRequestException(`Insufficient stock available for item ${dto.itemId}`);
    }

    record.available -= dto.quantity;
    record.reserved += dto.quantity;
    return this.inventoryRepository.save(record);
  }

  async release(dto: ReleaseInventoryDto): Promise<InventoryRecord> {
    const record = await this.inventoryRepository.findOne({ where: { itemId: dto.itemId } });
    if (!record) {
      throw new NotFoundException(`Inventory record not found for item ${dto.itemId}`);
    }

    if (record.reserved < dto.quantity) {
      throw new BadRequestException(`Cannot release more quantity than currently reserved for item ${dto.itemId}`);
    }

    record.available += dto.quantity;
    record.reserved -= dto.quantity;
    return this.inventoryRepository.save(record);
  }

  private async handleOrderCreated(envelope: EventEnvelope<OrderCreatedPayload>) {
    const payload = envelope.payload;

    // Idempotency check: ignore duplicate order.created if reservations already exist
    const existingReservations = await this.reservationRepository.find({
      where: { orderId: payload.orderId },
    });
    if (existingReservations.length > 0) {
      this.logger.log(`OrderCreated: Reservations for order ${payload.orderId} already exist. Ignoring duplicate event.`);
      return;
    }

    this.logger.log(`OrderCreated: Processing stock reservation for order ${payload.orderId}.`);

    // Verify stock availability for all items in the order
    const failedItems: { itemId: string; requestedQuantity: number; availableQuantity: number }[] = [];
    const inventoryRecordsToSave: { record: InventoryRecord; quantity: number }[] = [];

    for (const itemDto of payload.items) {
      let record = await this.inventoryRepository.findOne({ where: { itemId: itemDto.itemId } });
      if (!record) {
        // Create mock record if not exists
        record = this.inventoryRepository.create({
          itemId: itemDto.itemId,
          sku: `MOCK-${itemDto.itemId.toUpperCase()}`,
          available: 100,
          reserved: 0,
          total: 100,
        });
        await this.inventoryRepository.save(record);
      }

      if (record.available < itemDto.quantity) {
        failedItems.push({
          itemId: itemDto.itemId,
          requestedQuantity: itemDto.quantity,
          availableQuantity: record.available,
        });
      } else {
        inventoryRecordsToSave.push({ record, quantity: itemDto.quantity });
      }
    }

    if (failedItems.length > 0) {
      businessMetrics.incrementInventoryReservationFailures();
      this.logger.warn(`OrderCreated: Insufficient stock for order ${payload.orderId}. Failed items: ${JSON.stringify(failedItems)}`);
      
      // Publish inventory.failed
      const inventoryFailedPayload: InventoryFailedPayload = {
        orderId: payload.orderId,
        userId: payload.userId,
        reason: 'Insufficient stock for one or more items.',
        failedItems,
      };
      const inventoryFailedEnvelope = createEventEnvelope(
        'inventory.failed',
        inventoryFailedPayload,
        envelope.correlationId,
        envelope.eventId
      );
      await this.rabbitmqService.publish('inventory.failed', inventoryFailedEnvelope);
      return;
    }

    // Deduct stock and save reservation records
    for (const { record, quantity } of inventoryRecordsToSave) {
      record.available -= quantity;
      record.reserved += quantity;
      await this.inventoryRepository.save(record);

      const reservation = this.reservationRepository.create({
        orderId: payload.orderId,
        itemId: record.itemId,
        quantity,
      });
      await this.reservationRepository.save(reservation);
    }

    this.logger.log(`OrderCreated: Stock reserved successfully for order ${payload.orderId}.`);

    // Publish inventory.reserved
    const inventoryReservedPayload: InventoryReservedPayload = {
      orderId: payload.orderId,
      userId: payload.userId,
      items: payload.items.map((i) => ({ itemId: i.itemId, quantity: i.quantity })),
      totalAmount: payload.totalAmount,
      currency: payload.currency,
    };
    const inventoryReservedEnvelope = createEventEnvelope(
      'inventory.reserved',
      inventoryReservedPayload,
      envelope.correlationId,
      envelope.eventId
    );
    await this.rabbitmqService.publish('inventory.reserved', inventoryReservedEnvelope);
  }

  private async handlePaymentCompleted(envelope: EventEnvelope<PaymentCompletedPayload>) {
    const payload = envelope.payload;
    const reservations = await this.reservationRepository.find({
      where: { orderId: payload.orderId },
    });

    if (reservations.length === 0) {
      this.logger.log(`PaymentCompleted: No active stock reservations found for order ${payload.orderId}. Already finalized or rolled back.`);
      return;
    }

    this.logger.log(`PaymentCompleted: Finalizing stock reservation for order ${payload.orderId}.`);

    for (const res of reservations) {
      const record = await this.inventoryRepository.findOne({ where: { itemId: res.itemId } });
      if (record) {
        record.reserved -= res.quantity;
        record.total -= res.quantity; // Deduct total stock physically sold
        await this.inventoryRepository.save(record);
      }
      await this.reservationRepository.remove(res);
    }

    this.logger.log(`PaymentCompleted: Stock reservation finalized for order ${payload.orderId}.`);
  }

  private async handlePaymentFailed(envelope: EventEnvelope<PaymentFailedPayload>) {
    const payload = envelope.payload;
    const reservations = await this.reservationRepository.find({
      where: { orderId: payload.orderId },
    });

    if (reservations.length === 0) {
      this.logger.log(`PaymentFailed: No active stock reservations found for order ${payload.orderId}. Already rolled back.`);
      return;
    }

    this.logger.log(`PaymentFailed: Rolling back stock reservation for order ${payload.orderId}.`);

    for (const res of reservations) {
      const record = await this.inventoryRepository.findOne({ where: { itemId: res.itemId } });
      if (record) {
        record.available += res.quantity;
        record.reserved -= res.quantity;
        await this.inventoryRepository.save(record);
      }
      await this.reservationRepository.remove(res);
    }

    this.logger.log(`PaymentFailed: Stock reservation rolled back for order ${payload.orderId}.`);
  }
}
