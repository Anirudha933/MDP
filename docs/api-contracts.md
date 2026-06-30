# API Contracts - OrderFlow Cloud

This document outlines the REST API specifications for each microservice in the **OrderFlow Cloud** ecosystem. All requests and responses are in JSON format.

---

## 📦 Consistent Response Formats

All API responses are wrapped in a standard structure.

### 1. Success Response
```json
{
  "success": true,
  "data": { ... }
}
```

### 2. Error Response
```json
{
  "success": false,
  "statusCode": 400,
  "message": "Validation failed",
  "errors": [
    "email must be an email"
  ],
  "timestamp": "2026-06-30T16:30:00Z",
  "path": "/api/v1/auth/register"
}
```

---

## 🔐 Auth Service (`auth-service`)

Handles user registration and JWT authentication.

### 1. Register User
- **Endpoint**: `POST /api/v1/auth/register`
- **Request Body**:
  ```json
  {
    "email": "user@example.com",
    "password": "SecurePassword123!",
    "name": "Jane Doe"
  }
  ```
- **Response**: `201 Created`
  ```json
  {
    "success": true,
    "data": {
      "id": "e8a7bc9d-8c3b-47e1-8cfd-4d7a04cf642a",
      "email": "user@example.com",
      "name": "Jane Doe",
      "role": "CUSTOMER",
      "createdAt": "2026-06-30T16:30:00Z"
    }
  }
  ```
  *(Note: The first registered user in the system is automatically assigned the `ADMIN` role for local verification purposes; all subsequent registrations default to the `CUSTOMER` role).*

### 2. Login User
- **Endpoint**: `POST /api/v1/auth/login`
- **Request Body**:
  ```json
  {
    "email": "user@example.com",
    "password": "SecurePassword123!"
  }
  ```
- **Response**: `200 OK`
  ```json
  {
    "success": true,
    "data": {
      "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
      "expiresIn": 86400,
      "user": {
        "id": "e8a7bc9d-8c3b-47e1-8cfd-4d7a04cf642a",
        "email": "user@example.com",
        "name": "Jane Doe",
        "role": "CUSTOMER"
      }
    }
  }
  ```

### 3. Get User Profile
- **Endpoint**: `GET /api/v1/auth/profile`
- **Headers**:
  - `Authorization: Bearer <JWT_TOKEN>`
- **Response**: `200 OK`
  ```json
  {
    "success": true,
    "data": {
      "id": "e8a7bc9d-8c3b-47e1-8cfd-4d7a04cf642a",
      "email": "user@example.com",
      "name": "Jane Doe",
      "role": "CUSTOMER",
      "createdAt": "2026-06-30T16:30:00Z",
      "updatedAt": "2026-06-30T16:30:00Z"
    }
  }
  ```

---

## 📦 Catalog Service (`catalog-service`)

Manages the items portfolio.

### 1. List Items
- **Endpoint**: `GET /api/v1/items`
- **Response**: `200 OK`
  ```json
  {
    "success": true,
    "data": [
      {
        "id": "item_1",
        "name": "Cloud Native Mug",
        "description": "High-quality ceramic mug for distributed coffee drinking.",
        "price": 14.99,
        "currency": "USD",
        "sku": "ACC-MUG-001",
        "category": "Accessories"
      }
    ]
  }
  ```

### 2. Get Item By ID
- **Endpoint**: `GET /api/v1/items/:id`
- **Response**: `200 OK`
  ```json
  {
    "success": true,
    "data": {
      "id": "item_1",
      "name": "Cloud Native Mug",
      "description": "High-quality ceramic mug for distributed coffee drinking.",
      "price": 14.99,
      "currency": "USD",
      "sku": "ACC-MUG-001",
      "category": "Accessories"
    }
  }
  ```

### 3. Create Item
- **Endpoint**: `POST /api/v1/items`
- **Request Body**:
  ```json
  {
    "name": "Kubernetes Sticker Pack",
    "description": "Die-cut vinyl stickers of your favorite cloud native tools.",
    "price": 4.99,
    "currency": "USD",
    "sku": "ACC-STK-002",
    "category": "Accessories"
  }
  ```
- **Response**: `201 Created`
  ```json
  {
    "success": true,
    "data": {
      "id": "item_2",
      "name": "Kubernetes Sticker Pack",
      "description": "Die-cut vinyl stickers of your favorite cloud native tools.",
      "price": 4.99,
      "currency": "USD",
      "sku": "ACC-STK-002",
      "category": "Accessories"
    }
  }
  ```

### 4. Update Item
- **Endpoint**: `PATCH /api/v1/items/:id`
- **Request Body**:
  ```json
  {
    "price": 5.99
  }
  ```
- **Response**: `200 OK`
  ```json
  {
    "success": true,
    "data": {
      "id": "item_2",
      "name": "Kubernetes Sticker Pack",
      "description": "Die-cut vinyl stickers of your favorite cloud native tools.",
      "price": 5.99,
      "currency": "USD",
      "sku": "ACC-STK-002",
      "category": "Accessories"
    }
  }
  ```

### 5. Delete Item
- **Endpoint**: `DELETE /api/v1/items/:id`
- **Response**: `204 No Content`

---

## 🗃️ Inventory Service (`inventory-service`)

Manages stock levels and checks availability.

### 1. Check Item Availability
- **Endpoint**: `GET /api/v1/inventory/:itemId`
- **Response**: `200 OK`
  ```json
  {
    "success": true,
    "data": {
      "itemId": "item_1",
      "sku": "ACC-MUG-001",
      "available": 87,
      "reserved": 3,
      "total": 90
    }
  }
  ```

### 2. Reserve Stock (Mock)
- **Endpoint**: `POST /api/v1/inventory/reserve`
- **Request Body**:
  ```json
  {
    "itemId": "item_1",
    "quantity": 2
  }
  ```
- **Response**: `201 Created`
  ```json
  {
    "success": true,
    "data": {
      "itemId": "item_1",
      "sku": "ACC-MUG-001",
      "available": 85,
      "reserved": 5,
      "total": 90
    }
  }
  ```

### 3. Release Stock (Mock)
- **Endpoint**: `POST /api/v1/inventory/release`
- **Request Body**:
  ```json
  {
    "itemId": "item_1",
    "quantity": 2
  }
  ```
- **Response**: `201 Created`
  ```json
  {
    "success": true,
    "data": {
      "itemId": "item_1",
      "sku": "ACC-MUG-001",
      "available": 87,
      "reserved": 3,
      "total": 90
    }
  }
  ```

---

## 🛒 Order Service (`order-service`)

Manages client order placement.

### 1. Place Order
- **Endpoint**: `POST /api/v1/orders`
- **Headers**:
  - `Authorization: Bearer <JWT_TOKEN>` (Required)
- **Request Body**:
  ```json
  {
    "items": [
      {
        "itemId": "item_1",
        "quantity": 2
      }
    ],
    "shippingAddress": {
      "street": "123 Cloud Avenue",
      "city": "Microtown",
      "postalCode": "94016",
      "country": "USA"
    }
  }
  ```
- **Response**: `201 Created`
  ```json
  {
    "success": true,
    "data": {
      "orderId": "order_1",
      "userId": "e8a7bc9d-8c3b-47e1-8cfd-4d7a04cf642a",
      "status": "pending",
      "items": [
        {
          "id": "order_1_item_1",
          "itemId": "item_1",
          "quantity": 2,
          "priceAtPurchase": 14.99
        }
      ],
      "shippingAddress": {
        "street": "123 Cloud Avenue",
        "city": "Microtown",
        "postalCode": "94016",
        "country": "USA"
      },
      "totalAmount": 29.98,
      "currency": "USD",
      "createdAt": "2026-06-30T16:35:00Z",
      "updatedAt": "2026-06-30T16:35:00Z"
    }
  }
  ```

### 2. List Orders
- **Endpoint**: `GET /api/v1/orders`
- **Headers**:
  - `Authorization: Bearer <JWT_TOKEN>` (Required)
- **Response**: `200 OK`
  ```json
  {
    "success": true,
    "data": [
      {
        "orderId": "order_1",
        "userId": "e8a7bc9d-8c3b-47e1-8cfd-4d7a04cf642a",
        "status": "pending",
        "items": [
          {
            "id": "order_1_item_1",
            "itemId": "item_1",
            "quantity": 2,
            "priceAtPurchase": 14.99
          }
        ],
        "shippingAddress": {
          "street": "123 Cloud Avenue",
          "city": "Microtown",
          "postalCode": "94016",
          "country": "USA"
        },
        "totalAmount": 29.98,
        "currency": "USD",
        "createdAt": "2026-06-30T16:35:00Z",
        "updatedAt": "2026-06-30T16:35:00Z"
      }
    ]
  }
  ```
  *(Note: Enforces role-based visibility. CUSTOMER users see only their own orders. ADMIN users see all orders in the system).*

### 3. Get Order Details
- **Endpoint**: `GET /api/v1/orders/:id`
- **Headers**:
  - `Authorization: Bearer <JWT_TOKEN>` (Required)
- **Response**: `200 OK`
  ```json
  {
    "success": true,
    "data": {
      "orderId": "order_1",
      "userId": "e8a7bc9d-8c3b-47e1-8cfd-4d7a04cf642a",
      "status": "pending",
      "items": [
        {
          "id": "order_1_item_1",
          "itemId": "item_1",
          "quantity": 2,
          "priceAtPurchase": 14.99
        }
      ],
      "shippingAddress": {
        "street": "123 Cloud Avenue",
        "city": "Microtown",
        "postalCode": "94016",
        "country": "USA"
      },
      "totalAmount": 29.98,
      "currency": "USD",
      "createdAt": "2026-06-30T16:35:00Z",
      "updatedAt": "2026-06-30T16:35:00Z"
    }
  }
  ```
  *(Note: Enforces ownership checking. CUSTOMER users can only retrieve details of their own orders; other orders return `403 Forbidden`).*

---

## 💳 Payment Service (`payment-service`)

Manages simulated payment logs in PostgreSQL.

### 1. Process Payment (Simulated)
- **Endpoint**: `POST /api/v1/payments`
- **Headers**:
  - `Authorization: Bearer <JWT_TOKEN>` (Required)
- **Request Body**:
  ```json
  {
    "orderId": "order_1",
    "amount": 29.98,
    "currency": "USD"
  }
  ```
- **Response**: `201 Created`
  ```json
  {
    "success": true,
    "data": {
      "paymentId": "pay_1",
      "orderId": "order_1",
      "amount": 29.98,
      "currency": "USD",
      "status": "succeeded",
      "transactionId": "ch_XYZ12345",
      "provider": "stripe",
      "createdAt": "2026-06-30T16:35:10Z"
    }
  }
  ```

### 2. Get Payment Details
- **Endpoint**: `GET /api/v1/payments/:id`
- **Headers**:
  - `Authorization: Bearer <JWT_TOKEN>` (Required)
- **Response**: `200 OK`
  ```json
  {
    "success": true,
    "data": {
      "paymentId": "pay_1",
      "orderId": "order_1",
      "amount": 29.98,
      "currency": "USD",
      "status": "succeeded",
      "transactionId": "ch_XYZ12345",
      "provider": "stripe",
      "createdAt": "2026-06-30T16:35:10Z"
    }
  }
  ```

---

## 🔔 Notification Service (`notification-service`)

Manages notification logs in PostgreSQL.

### 1. List Sent/Queued Notifications
- **Endpoint**: `GET /api/v1/notifications`
- **Headers**:
  - `Authorization: Bearer <JWT_TOKEN>` (Required)
- **Response**: `200 OK`
  ```json
  {
    "success": true,
    "data": [
      {
        "id": "notif_1",
        "recipient": "user@example.com",
        "channel": "email",
        "subject": "Welcome to OrderFlow Cloud!",
        "body": "Thank you for registering. We are excited to have you!",
        "status": "sent",
        "createdAt": "2026-06-30T15:30:00Z"
      }
    ]
  }
  ```
