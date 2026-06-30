# Event Contracts - OrderFlow Cloud

This document specifies the RabbitMQ messaging topology and event schema definitions used for asynchronous service communication in **OrderFlow Cloud**.

---

## 📢 Messaging Topology

OrderFlow Cloud uses a choreographed saga pattern. Services communicate asynchronously using a **RabbitMQ Topic Exchange**. 

- **Exchange Name**: `orderflow.events`
- **Exchange Type**: `topic`
- **Durable**: `true`

### Queue Bindings Matrix

| Routing Key | Source Service | Target Service(s) | Queue Name | Action Taken |
| :--- | :--- | :--- | :--- | :--- |
| `order.created` | `order-service` | `inventory-service` | `inventory.order-created` | Attempt item stock reservation |
| `inventory.reserved` | `inventory-service` | `payment-service` | `payment.inventory-reserved` | Initiate transaction processing |
| `inventory.failed` | `inventory-service` | `order-service` | `order.inventory-failed` | Mark order as CANCELLED |
| `payment.completed` | `payment-service` | `order-service`, `inventory-service` | `order.payment-completed`, `inventory.payment-completed` | Mark order as COMPLETED & finalize reserved stock |
| `payment.failed` | `payment-service` | `order-service`, `inventory-service` | `order.payment-failed`, `inventory.payment-failed` | Mark order as FAILED & rollback reserved stock |
| `notification.requested` | Any Service | `notification-service` | `notification.send-dispatcher` | Log a notification record as `sent` |

---

## 📄 Standard Event Envelope Structure

Every event payload published to the broker is wrapped in a standard event envelope from `@orderflow/common`:

```json
{
  "eventId": "f7d7c67c-d6b7-4c4f-9a7f-94d7b27521ab",
  "eventType": "order.created",
  "version": 1,
  "occurredAt": "2026-06-30T23:11:00.000Z",
  "correlationId": "8b088888-4444-4444-4444-121212121212",
  "causationId": null,
  "payload": {}
}
```

---

## 📄 Payload Schemas

### 1. `order.created`
- **Routing Key**: `order.created`
- **Producer**: `order-service`
- **Consumers**: `inventory-service`
- **Description**: Emitted when a client successfully creates a new order.
- **Payload Structure**:
  ```json
  {
    "orderId": "order_1",
    "userId": "usr_abc123",
    "items": [
      {
        "itemId": "item_1",
        "quantity": 2,
        "unitPrice": 14.99
      }
    ],
    "totalAmount": 29.98,
    "currency": "USD"
  }
  ```

---

### 2. `inventory.reserved`
- **Routing Key**: `inventory.reserved`
- **Producer**: `inventory-service`
- **Consumers**: `payment-service`
- **Description**: Broadcast when stock is successfully reserved for all items in the order.
- **Payload Structure**:
  ```json
  {
    "orderId": "order_1",
    "userId": "usr_abc123",
    "items": [
      {
        "itemId": "item_1",
        "quantity": 2
      }
    ],
    "totalAmount": 29.98,
    "currency": "USD"
  }
  ```

---

### 3. `inventory.failed`
- **Routing Key**: `inventory.failed`
- **Producer**: `inventory-service`
- **Consumers**: `order-service`
- **Description**: Emitted when inventory checks fail due to insufficient stock.
- **Payload Structure**:
  ```json
  {
    "orderId": "order_1",
    "userId": "usr_abc123",
    "reason": "Insufficient stock for one or more items.",
    "failedItems": [
      {
        "itemId": "item_1",
        "requestedQuantity": 100,
        "availableQuantity": 87
      }
    ]
  }
  ```

---

### 4. `payment.completed`
- **Routing Key**: `payment.completed`
- **Producer**: `payment-service`
- **Consumers**: `order-service`, `inventory-service`
- **Description**: Fired upon successful transaction processing.
- **Payload Structure**:
  ```json
  {
    "orderId": "order_1",
    "userId": "usr_abc123",
    "paymentId": "pay_1",
    "amount": 29.98,
    "currency": "USD",
    "status": "succeeded"
  }
  ```

---

### 5. `payment.failed`
- **Routing Key**: `payment.failed`
- **Producer**: `payment-service`
- **Consumers**: `order-service`, `inventory-service`
- **Description**: Fired when payment is rejected (e.g. amount is `999.99`).
- **Payload Structure**:
  ```json
  {
    "orderId": "order_1",
    "userId": "usr_abc123",
    "paymentId": "pay_2",
    "amount": 999.99,
    "currency": "USD",
    "reason": "Simulated payment processing failure."
  }
  ```

---

### 6. `notification.requested`
- **Routing Key**: `notification.requested`
- **Producer**: `order-service`, `inventory-service`, `payment-service`
- **Consumers**: `notification-service`
- **Description**: Broadcast when a customer notification needs to be logged.
- **Payload Structure**:
  ```json
  {
    "userId": "usr_abc123",
    "orderId": "order_1",
    "channel": "email",
    "recipient": "customer@orderflow.io",
    "subject": "Order Created",
    "body": "Your order order_1 has been successfully placed and is PENDING."
  }
  ```
