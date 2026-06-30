import { Injectable, NotFoundException, ForbiddenException, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CreateOrderDto } from './dto/create-order.dto';
import { Order, OrderItem } from './order.entity';
import {
  RabbitMQService,
  createEventEnvelope,
  EventEnvelope,
  OrderCreatedPayload,
  InventoryFailedPayload,
  PaymentCompletedPayload,
  PaymentFailedPayload,
  NotificationRequestedPayload,
  OrderFlowLogger,
  businessMetrics,
} from '@orderflow/common';

@Injectable()
export class OrdersService implements OnModuleInit {
  private readonly logger = new OrderFlowLogger('OrdersService');

  constructor(
    @InjectRepository(Order)
    private readonly orderRepository: Repository<Order>,
    @InjectRepository(OrderItem)
    private readonly orderItemRepository: Repository<OrderItem>,
    private readonly rabbitmqService: RabbitMQService,
  ) {}

  async onModuleInit() {
    // 1. Subscribe to inventory.failed
    await this.rabbitmqService.subscribe(
      'order.inventory-failed',
      'inventory.failed',
      async (envelope: EventEnvelope<InventoryFailedPayload>) => {
        await this.handleInventoryFailed(envelope);
      }
    );

    // 2. Subscribe to payment.completed
    await this.rabbitmqService.subscribe(
      'order.payment-completed',
      'payment.completed',
      async (envelope: EventEnvelope<PaymentCompletedPayload>) => {
        await this.handlePaymentCompleted(envelope);
      }
    );

    // 3. Subscribe to payment.failed
    await this.rabbitmqService.subscribe(
      'order.payment-failed',
      'payment.failed',
      async (envelope: EventEnvelope<PaymentFailedPayload>) => {
        await this.handlePaymentFailed(envelope);
      }
    );
  }

  async findAll(user: any): Promise<Order[]> {
    if (user.role === 'ADMIN') {
      return this.orderRepository.find();
    }
    return this.orderRepository.find({ where: { userId: user.id } });
  }

  async findOne(id: string, user: any): Promise<Order> {
    const order = await this.orderRepository.findOne({ where: { orderId: id } });
    if (!order) {
      throw new NotFoundException(`Order with ID ${id} not found`);
    }

    if (user.role !== 'ADMIN' && order.userId !== user.id) {
      throw new ForbiddenException('You do not have permission to view this order');
    }

    return order;
  }

  async create(dto: CreateOrderDto, user: any): Promise<Order> {
    const count = await this.orderRepository.count();
    const orderId = `order_${count + 1}`;

    const items: OrderItem[] = [];
    let totalAmount = 0;

    for (const itemDto of dto.items) {
      const priceAtPurchase = 14.99; // Mock price in Phase 2
      totalAmount += priceAtPurchase * itemDto.quantity;

      const orderItem = this.orderItemRepository.create({
        id: `${orderId}_${itemDto.itemId}`,
        itemId: itemDto.itemId,
        quantity: itemDto.quantity,
        priceAtPurchase,
      });
      items.push(orderItem);
    }

    const order = this.orderRepository.create({
      orderId,
      userId: user.id,
      status: 'PENDING',
      shippingAddress: dto.shippingAddress,
      totalAmount,
      currency: 'USD',
      items,
    });

    const savedOrder = await this.orderRepository.save(order);

    // Increment business metric for orders created
    businessMetrics.incrementOrdersCreated();

    // Publish order.created
    const orderCreatedPayload: OrderCreatedPayload = {
      orderId: savedOrder.orderId,
      userId: savedOrder.userId,
      items: savedOrder.items.map((item) => ({
        itemId: item.itemId,
        quantity: item.quantity,
        unitPrice: item.priceAtPurchase,
      })),
      totalAmount: savedOrder.totalAmount,
      currency: savedOrder.currency,
    };
    const orderCreatedEnvelope = createEventEnvelope('order.created', orderCreatedPayload);
    await this.rabbitmqService.publish('order.created', orderCreatedEnvelope);

    // Publish notification.requested
    const notificationPayload: NotificationRequestedPayload = {
      userId: savedOrder.userId,
      orderId: savedOrder.orderId,
      channel: 'email',
      recipient: user.email || 'customer@orderflow.io',
      subject: 'Order Created',
      body: `Your order ${savedOrder.orderId} has been successfully placed and is PENDING.`,
    };
    const notificationEnvelope = createEventEnvelope(
      'notification.requested',
      notificationPayload,
      orderCreatedEnvelope.correlationId,
      orderCreatedEnvelope.eventId
    );
    await this.rabbitmqService.publish('notification.requested', notificationEnvelope);

    return savedOrder;
  }

  private async handleInventoryFailed(envelope: EventEnvelope<InventoryFailedPayload>) {
    const payload = envelope.payload;
    const order = await this.orderRepository.findOne({ where: { orderId: payload.orderId } });
    if (!order) {
      this.logger.warn(`InventoryFailed: Order with ID ${payload.orderId} not found.`);
      return;
    }

    // Idempotency: avoid invalid transitions (completed/failed/cancelled should not transition again)
    if (['COMPLETED', 'FAILED', 'CANCELLED'].includes(order.status)) {
      this.logger.log(`InventoryFailed: Order ${order.orderId} already in final state ${order.status}. Ignoring.`);
      return;
    }

    order.status = 'CANCELLED';
    await this.orderRepository.save(order);
    businessMetrics.incrementOrdersFailed();
    this.logger.log(`Order ${order.orderId} status updated to CANCELLED due to inventory failure.`);

    // Publish notification.requested
    const notificationPayload: NotificationRequestedPayload = {
      userId: order.userId,
      orderId: order.orderId,
      channel: 'email',
      recipient: 'customer@orderflow.io',
      subject: 'Order Cancelled - Out of Stock',
      body: `Your order ${order.orderId} was cancelled because inventory is unavailable: ${payload.reason}.`,
    };
    const notificationEnvelope = createEventEnvelope(
      'notification.requested',
      notificationPayload,
      envelope.correlationId,
      envelope.eventId
    );
    await this.rabbitmqService.publish('notification.requested', notificationEnvelope);
  }

  private async handlePaymentCompleted(envelope: EventEnvelope<PaymentCompletedPayload>) {
    const payload = envelope.payload;
    const order = await this.orderRepository.findOne({ where: { orderId: payload.orderId } });
    if (!order) {
      this.logger.warn(`PaymentCompleted: Order with ID ${payload.orderId} not found.`);
      return;
    }

    // Idempotency: avoid invalid transitions
    if (['COMPLETED', 'FAILED', 'CANCELLED'].includes(order.status)) {
      this.logger.log(`PaymentCompleted: Order ${order.orderId} already in final state ${order.status}. Ignoring.`);
      return;
    }

    order.status = 'COMPLETED';
    await this.orderRepository.save(order);
    this.logger.log(`Order ${order.orderId} status updated to COMPLETED.`);

    // Publish notification.requested
    const notificationPayload: NotificationRequestedPayload = {
      userId: order.userId,
      orderId: order.orderId,
      channel: 'email',
      recipient: 'customer@orderflow.io',
      subject: 'Order Confirmed',
      body: `Your order ${order.orderId} has been successfully paid and is COMPLETED. Payment ID: ${payload.paymentId}`,
    };
    const notificationEnvelope = createEventEnvelope(
      'notification.requested',
      notificationPayload,
      envelope.correlationId,
      envelope.eventId
    );
    await this.rabbitmqService.publish('notification.requested', notificationEnvelope);
  }

  private async handlePaymentFailed(envelope: EventEnvelope<PaymentFailedPayload>) {
    const payload = envelope.payload;
    const order = await this.orderRepository.findOne({ where: { orderId: payload.orderId } });
    if (!order) {
      this.logger.warn(`PaymentFailed: Order with ID ${payload.orderId} not found.`);
      return;
    }

    // Idempotency: avoid invalid transitions
    if (['COMPLETED', 'FAILED', 'CANCELLED'].includes(order.status)) {
      this.logger.log(`PaymentFailed: Order ${order.orderId} already in final state ${order.status}. Ignoring.`);
      return;
    }

    order.status = 'FAILED';
    await this.orderRepository.save(order);
    businessMetrics.incrementOrdersFailed();
    this.logger.log(`Order ${order.orderId} status updated to FAILED due to payment rejection.`);

    // Publish notification.requested
    const notificationPayload: NotificationRequestedPayload = {
      userId: order.userId,
      orderId: order.orderId,
      channel: 'email',
      recipient: 'customer@orderflow.io',
      subject: 'Order Payment Failed',
      body: `Your payment for order ${order.orderId} failed. Reason: ${payload.reason}. Order status: FAILED.`,
    };
    const notificationEnvelope = createEventEnvelope(
      'notification.requested',
      notificationPayload,
      envelope.correlationId,
      envelope.eventId
    );
    await this.rabbitmqService.publish('notification.requested', notificationEnvelope);
  }
}
