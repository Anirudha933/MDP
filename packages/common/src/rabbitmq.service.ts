import { Injectable, OnModuleDestroy } from '@nestjs/common';
import * as amqp from 'amqplib';
import { OrderFlowLogger } from './logger';
import { EventEnvelope } from './events';
import { correlationStore, getCorrelationId } from './correlation';
import * as crypto from 'crypto';

@Injectable()
export class RabbitMQService implements OnModuleDestroy {
  private readonly logger = new OrderFlowLogger('RabbitMQService');
  private connection: amqp.ChannelModel | null = null;
  private channel: amqp.Channel | null = null;
  private readonly exchangeName = 'orderflow.events';
  private connectionPromise: Promise<void> | null = null;

  constructor() {
    // Start connecting eagerly
    this.connect();
  }

  private async connect(): Promise<void> {
    if (this.connectionPromise) {
      return this.connectionPromise;
    }

    this.connectionPromise = (async () => {
      try {
        const url = process.env.RABBITMQ_URL || 'amqp://localhost:5672';
        this.logger.log(`Connecting to RabbitMQ at ${url}...`);
        this.connection = await amqp.connect(url);
        this.channel = await this.connection.createChannel();
        
        // Assert the single topic exchange
        await this.channel.assertExchange(this.exchangeName, 'topic', { durable: true });
        
        this.logger.log('Successfully connected to RabbitMQ and asserted exchange.');
        
        this.connection.on('error', (err) => {
          this.logger.error(`Connection error: ${err.message}`);
          this.reconnect();
        });

        this.connection.on('close', () => {
          this.logger.warn('Connection closed. Reconnecting...');
          this.reconnect();
        });
      } catch (error) {
        this.logger.error(`Failed to connect to RabbitMQ: ${error.message}`);
        this.reconnect();
      }
    })();

    return this.connectionPromise;
  }

  private reconnect() {
    this.connectionPromise = null;
    this.connection = null;
    this.channel = null;
    setTimeout(() => this.connect(), 5000);
  }

  async publish(routingKey: string, envelope: EventEnvelope<any>): Promise<void> {
    await this.connect();
    if (!this.channel) {
      throw new Error('RabbitMQ channel is not available.');
    }

    // Auto-propagate current correlation ID if it's missing in the envelope
    if (!envelope.correlationId) {
      envelope.correlationId = getCorrelationId() || crypto.randomUUID();
    }

    const messageBuffer = Buffer.from(JSON.stringify(envelope));
    this.channel.publish(this.exchangeName, routingKey, messageBuffer, {
      persistent: true,
    });
    this.logger.log(`Published event "${envelope.eventType}" with routing key "${routingKey}". CorrelationId: ${envelope.correlationId}`);
  }

  async subscribe(
    queueName: string,
    routingKey: string,
    onMessage: (envelope: EventEnvelope<any>) => Promise<void>,
    options: { maxRetries?: number; backoffMs?: number } = {}
  ): Promise<void> {
    await this.connect();
    if (!this.channel) {
      throw new Error('RabbitMQ channel is not available.');
    }

    const maxRetries = options.maxRetries ?? 3;
    const backoffMs = options.backoffMs ?? 1000;

    // Assert the queue
    await this.channel.assertQueue(queueName, { durable: true });
    // Bind queue to the topic exchange
    await this.channel.bindQueue(queueName, this.exchangeName, routingKey);

    this.logger.log(`Subscribed to queue "${queueName}" for routing key "${routingKey}"`);

    await this.channel.consume(
      queueName,
      async (msg) => {
        if (!msg) return;

        let envelope: EventEnvelope<any>;
        try {
          envelope = JSON.parse(msg.content.toString());
        } catch (parseError) {
          this.logger.error(`Failed to parse incoming message in queue "${queueName}": ${parseError.message}`);
          // Reject invalid JSON immediately without requeuing
          this.channel?.nack(msg, false, false);
          return;
        }

        const correlationId = envelope.correlationId || crypto.randomUUID();

        // Run handling logic inside correlation storage context to preserve correlationId across callbacks/logs
        await correlationStore.run({ correlationId }, async () => {
          let attempt = 0;
          let success = false;

          while (attempt < maxRetries && !success) {
            try {
              await onMessage(envelope);
              success = true;
              this.channel?.ack(msg);
            } catch (handlerError) {
              attempt++;
              this.logger.error(
                `Error processing event "${envelope.eventType}" in queue "${queueName}" (attempt ${attempt}/${maxRetries}): ${handlerError.message}`
              );
              if (attempt < maxRetries) {
                await new Promise((resolve) => setTimeout(resolve, backoffMs * attempt));
              }
            }
          }

          if (!success) {
            this.logger.error(
              `Permanently failed to process event "${envelope.eventType}" in queue "${queueName}" after ${maxRetries} attempts. Rejecting message.`
            );
            // Reject message without requeueing to avoid infinite loop
            this.channel?.nack(msg, false, false);
          }
        });
      },
      { noAck: false }
    );
  }

  async onModuleDestroy(): Promise<void> {
    try {
      if (this.channel) {
        await this.channel.close();
      }
      if (this.connection) {
        await this.connection.close();
      }
      this.logger.log('RabbitMQ connection closed gracefully.');
    } catch (err) {
      this.logger.error(`Error closing RabbitMQ connection: ${err.message}`);
    }
  }
}
