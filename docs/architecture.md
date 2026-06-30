# Architecture Documentation - OrderFlow Cloud

This document provides a detailed overview of the system architecture, design decisions, and data flow topologies of **OrderFlow Cloud**.

---

## 🏗️ System Architecture

OrderFlow Cloud is built on a distributed microservices pattern. It utilizes a **hybrid communication model** combining synchronous HTTP/REST for user interaction and asynchronous event-driven messaging (choreographed saga pattern) for order processing pipelines.

```mermaid
graph TD
    classDef client fill:#f9f,stroke:#333,stroke-width:2px;
    classDef gateway fill:#bbf,stroke:#333,stroke-width:2px;
    classDef service fill:#bfb,stroke:#333,stroke-width:1px;
    classDef db fill:#fbb,stroke:#333,stroke-width:1px,stroke-dasharray: 5 5;
    classDef broker fill:#fdb,stroke:#333,stroke-width:2px;
    classDef monitoring fill:#dfd,stroke:#333,stroke-width:1px;

    Client["Web/Mobile Client"]:::client
    Gateway["API Gateway (api-gateway)"]:::gateway
    
    %% Services
    Auth["Auth Service (auth-service)"]:::service
    Catalog["Catalog Service (catalog-service)"]:::service
    Order["Order Service (order-service)"]:::service
    Inventory["Inventory Service (inventory-service)"]:::service
    Payment["Payment Service (payment-service)"]:::service
    Notif["Notification Service (notification-service)"]:::service
    
    %% Databases
    AuthDB[("Auth DB (PostgreSQL)")]:::db
    CatalogDB[("Catalog DB (PostgreSQL)")]:::db
    OrderDB[("Order DB (PostgreSQL)")]:::db
    InventoryDB[("Inventory DB (PostgreSQL)")]:::db
    PaymentDB[("Payment DB (PostgreSQL)")]:::db
    NotifDB[("Notification DB (PostgreSQL)")]:::db

    %% Message Broker
    Broker[["RabbitMQ Event Broker"]]:::broker

    %% Connections - Client to Gateway
    Client -->|REST / HTTPS| Gateway

    %% Connections - Sync Requests
    Gateway -->|REST / Auth check| Auth
    Gateway -->|REST / Catalog queries| Catalog
    Gateway -->|REST / Order placement| Order

    %% DB Connections
    Auth --> AuthDB
    Catalog --> CatalogDB
    Order --> OrderDB
    Inventory --> InventoryDB
    Payment --> PaymentDB
    Notif --> NotifDB

    %% Async Pub/Sub
    Order -.->|Publish: order.created, notification.requested| Broker
    Inventory -.->|Publish: inventory.reserved, inventory.failed| Broker
    Payment -.->|Publish: payment.completed, payment.failed| Broker
    
    Broker -.->|Consume: order.created, payment.completed, payment.failed| Inventory
    Broker -.->|Consume: inventory.reserved| Payment
    Broker -.->|Consume: payment.completed, payment.failed, inventory.failed| Order
    Broker -.->|Consume: notification.requested| Notif
```

---

## ⚡ Core Technologies & Architectural Decisions

### 1. API Gateway Pattern
- **Component**: `apps/api-gateway/`
- **Purpose**: Act as a single point of entry for client traffic. It manages CORS, rate limiting, and route forwarding.
- **Decision**: Simplifies client integration by shielding internal service structures and ports, and routes `/api/v1/*` routes to service-local routes (e.g., `/items`, `/inventory`, `/orders`).

### 2. Database per Service
- **Component**: Dedicated **PostgreSQL** instances for identity, catalog, inventory, order, payment, and notification services (Persisted with PostgreSQL databases using TypeORM in Phase 2).
- **Purpose**: Strict segregation of schemas and storage.
- **Decision**: Avoids database coupling. A failure or performance degradation in the `catalog-service` database does not affect the `order-service` database. Data queries across services are avoided; services instead rely on async events to build read projections where necessary.

### 3. Asynchronous Messaging (Event Broker)
- **Component**: **RabbitMQ** (Phase 3)
- **Topology**: A single topic exchange (`orderflow.events`) mapping routing keys to durable queues per service to implement pub/sub messaging patterns.
- **Decision**: RabbitMQ provides high throughput, reliable delivery, and support for complex routing. Asynchronous event processing prevents cascading service failures and reduces request latency by returning immediate responses to users while doing work out-of-band.

### 4. Choreographed Saga Pattern for Order Fulfillment
- **Process**: The lifecycle of an order (creation, stock reservation, payment, shipment/delivery preparation) is orchestrated asynchronously.
- **Compensation**: If inventory is insufficient or payment fails, compensatory events (`inventory.failed`, `payment.failed`) are broadcasted to update preceding steps and roll back stock reservation, achieving eventual consistency.

---

## 🔄 Sequence Diagram: Order Processing Saga

The diagram below outlines the step-by-step transaction flow, showing both success paths and the compensation rollback logic:

```mermaid
sequenceDiagram
    autonumber
    actor Client
    participant Gateway as API Gateway
    participant Auth as Auth Service
    participant Order as Order Service
    participant Msg as RabbitMQ (Message Broker)
    participant Inv as Inventory Service
    participant Pay as Payment Service
    participant Notif as Notification Service

    Client->>Gateway: POST /api/v1/orders (Create Order request + JWT)
    Gateway->>Auth: Validate JWT Token
    Auth-->>Gateway: Token valid (User Context)
    Gateway->>Order: Forward Create Order
    Order->>Order: Create Order in PENDING state
    Order->>Msg: Publish event: "order.created"
    Order->>Msg: Publish event: "notification.requested" (Order Confirmation - PENDING)
    Order-->>Gateway: 201 Created (Order Response)
    Gateway-->>Client: 201 Created (Order ID)

    Note over Msg, Inv: Event-Driven Processing Starts
    Msg-)Inv: Deliver event "order.created"
    Inv->>Inv: Reserve Inventory items
    alt Inventory Available
        Inv->>Msg: Publish event "inventory.reserved"
        Msg-)Pay: Deliver event "inventory.reserved"
        Pay->>Pay: Process Payment (Simulated)
        alt Payment Successful
            Pay->>Msg: Publish event "payment.completed"
            Msg-)Order: Deliver event "payment.completed"
            Order->>Order: Update Order status to COMPLETED
            Order->>Msg: Publish event "notification.requested" (Order Confirmed - COMPLETED)
            Msg-)Inv: Deliver event "payment.completed"
            Inv->>Inv: Finalize stock (Deduct reserved from total)
        else Payment Failed
            Pay->>Msg: Publish event "payment.failed"
            Msg-)Order: Deliver event "payment.failed"
            Order->>Order: Update Order status to FAILED
            Order->>Msg: Publish event "notification.requested" (Order Failed - FAILED)
            Msg-)Inv: Deliver event "payment.failed"
            Inv->>Inv: Rollback stock (Restore available)
        end
    else Inventory Insufficient
        Inv->>Msg: Publish event "inventory.failed"
        Msg-)Order: Deliver event "inventory.failed"
        Order->>Order: Update Order status to CANCELLED
        Order->>Msg: Publish event "notification.requested" (Order Cancelled - Out of Stock)
    end
    
    Msg-)Notif: Deliver event "notification.requested"
    Notif->>Notif: Save Notification record as sent
```

---

## 🌐 Infrastructure as Code (IaC) Layer (Terraform)

The platform leverages **Terraform** to provision and manage network, compute, and security resources in a declarative, reproducible manner.

### 1. Network Topology (AWS VPC)
- **Virtual Private Cloud (VPC)**: Custom `10.0.0.0/16` network isolation.
- **Subnet Distribution**: Distributes multiple public subnets across active Availability Zones (e.g., `us-east-1a`, `us-east-1b`) for high-availability routing.
- **Internet Gateway (IGW)**: Provides ingress and egress routes for public-facing subnets.
- **Optional Production-Style Private Subnets**: Supports nesting sensitive database resources inside private subnets routing through NAT Gateways (commented out in the core template to prevent hourly cloud billing).

### 2. Compute Orchestration (EC2 & k3s Bootstrapping)
- **EC2 VM**: Standard Free Tier-eligible compute instance (`t3.micro`/`t2.micro`) hosting the application.
- **User Data Bootstrapping**: A launch shell script automates system updates, installs the Docker Engine and Docker Compose, and provisions a single-node lightweight Kubernetes control plane (**k3s**) for local K8s experimentation.

### 3. Security Firewall Rules (Security Groups)
- **SSH Rule**: Restricts port 22 access (configured via variables, default `0.0.0.0/0` for dev flexibility).
- **Web Traffic Rules**: Standard HTTP (80) and HTTPS (443) ingress routes.
- **Gateway Route**: Port 3000 ingress directly permitted for external API test suites.
- **Observability Route**: Port 31000 ingress permitted for remote Grafana monitoring checks.

### 4. Local IaC Sandbox (Docker Provider)
- **Local Orchestration**: Uses the `kreuzwerker/docker` provider to provision a custom Docker network, PostgreSQL database (with auto-mounted schemas), and a RabbitMQ broker directly on the local machine.
- **Use Case**: Allows testing and verifying Terraform logic (variables, state files, outputs, syntax validations) without signing up for cloud services or incurring billing fees.

