import * as crypto from 'crypto';
import { getCorrelationId } from './correlation';

export interface EventEnvelope<T> {
  eventId: string;
  eventType: string;
  version: number;
  occurredAt: string;
  correlationId: string;
  causationId: string | null;
  payload: T;
}

// 1. order.created
export interface OrderCreatedPayload {
  orderId: string;
  userId: string;
  items: {
    itemId: string;
    quantity: number;
    unitPrice: number;
  }[];
  totalAmount: number;
  currency: string;
}

// 2. inventory.reserved
export interface InventoryReservedPayload {
  orderId: string;
  userId: string;
  items: {
    itemId: string;
    quantity: number;
  }[];
  totalAmount: number;
  currency: string;
}

// 3. inventory.failed
export interface InventoryFailedPayload {
  orderId: string;
  userId: string;
  reason: string;
  failedItems: {
    itemId: string;
    requestedQuantity: number;
    availableQuantity: number;
  }[];
}

// 4. payment.completed
export interface PaymentCompletedPayload {
  orderId: string;
  userId: string;
  paymentId: string;
  amount: number;
  currency: string;
  status: string;
}

// 5. payment.failed
export interface PaymentFailedPayload {
  orderId: string;
  userId: string;
  paymentId: string;
  amount: number;
  currency: string;
  reason: string;
}

// 6. notification.requested
export interface NotificationRequestedPayload {
  userId: string;
  orderId: string;
  channel: 'email' | 'sms';
  recipient: string;
  subject: string;
  body: string;
}

/**
 * Creates a standard event envelope.
 */
export function createEventEnvelope<T>(
  eventType: string,
  payload: T,
  correlationId?: string,
  causationId?: string | null
): EventEnvelope<T> {
  const cId = correlationId || getCorrelationId() || crypto.randomUUID();
  return {
    eventId: crypto.randomUUID(),
    eventType,
    version: 1,
    occurredAt: new Date().toISOString(),
    correlationId: cId,
    causationId: causationId || null,
    payload,
  };
}
