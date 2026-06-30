# System Design & Interview Guide - OrderFlow Cloud

This guide provides deep-dive explanations of the system design choices, trade-offs, and implementation patterns used in **OrderFlow Cloud**. It is structured to help you discuss these engineering topics during interviews.

---

## 🏛️ Architecture & System Design Decisions

### 1. Why microservices instead of a monolith for this project?
*   **Domain Decomposition**: The business operations naturally divide into distinct subdomains: Authentication (Identity), Catalog (Item details/pricing), Inventory (Stock checks/reservations), Orders (Transactions), Payments (Transacting money), and Notifications (Email/SMS dispatch).
*   **Independent Scalability**: In a real e-commerce scenario, the Catalog service gets millions of read queries (browsing), whereas the Payment and Order services only handle actual checkout writes. With microservices, we can scale the Catalog replicas up without wasting CPU/Memory on Payment services.
*   **Decoupled Failure Domains**: If the Notification Service crashes due to an external SMTP failure, the core checkout system (Order and Payment) remains fully functional. In a monolith, a memory leak or unhandled exception in notifications could crash the entire checkout pipeline.
*   **Independent Deployments**: Development teams can update and deploy changes to the `catalog-service` without requiring a full coordination and release cycle of the core `order-service`.

### 2. What are the trade-offs of using microservices here?
*   **Operational Complexity**: Instead of managing one application and one database, we orchestrate 7 separate microservices, 6 databases, a message broker, and an Ingress Gateway.
*   **Distributed Transactions**: Standard database transactions (`BEGIN...COMMIT`) cannot span service boundaries due to database isolation. We have to handle consistency using application-level patterns like the Saga Pattern.
*   **Network Latency**: Inter-service communication introduces network overhead compared to simple in-memory function calls inside a monolith.

### 3. Why did you choose a database-per-service pattern?
*   **Strict Separation of Concerns**: Each microservice fully owns its database schema. No service can directly query another service's database, avoiding tight coupling.
*   **Technology Matching**: Although we use PostgreSQL for all services here for local deployment simplicity, this architecture allows us to change database engines based on service needs (e.g., using Redis for rapid inventory checks or MongoDB for flexible catalog documents) without impacting other services.
*   **Schema Autonomy**: The `catalog-service` team can alter their item schemas without breaking the queries or database references of the `order-service`.

---

## 📢 Asynchronous Messaging & Event-Driven Patterns

### 1. Why use RabbitMQ instead of Kafka or direct HTTP calls?
*   **Why not HTTP? (Sync)**: If the Order service called the Inventory and Payment services synchronously via HTTP during checkout, a network hiccup or temporary downtime in the Payment service would cause the entire checkout transaction to fail immediately, creating a poor user experience. HTTP also blocks the client connection, raising API gateway timeout risks.
*   **Why RabbitMQ? (Async AMQP)**: RabbitMQ is a lightweight message broker that excels at routing messages to specific queues via complex routing keys (using topic exchanges). It provides low-overhead, sub-millisecond delivery latency, and handles queue state management easily.
*   **Why not Kafka?**: Kafka is a distributed event log designed for high-throughput stream processing, log retention, and event-replay. Order processing is transactional and queue-centric (each order needs to be processed exactly once and deleted from the active queue upon completion), which fits RabbitMQ's message broker model perfectly. Kafka would add unnecessary operational overhead (zookeeper/kraft, partitions tuning) for this use case.

### 2. How is the Choreographed Saga Pattern implemented?
Instead of a central orchestrator service dictating the workflow (Orchestrated Saga), we use **Choreography**, where each service listens to events and decides what action to take independently:
1.  `api-gateway` routes `POST /orders` to `order-service`.
2.  `order-service` writes the order to database in `PENDING` state and publishes an `order.created` event.
3.  `inventory-service` consumes `order.created`, attempts to reserve items, writes reservation details, and publishes `inventory.reserved` (success) or `inventory.failed` (stock out).
4.  `payment-service` consumes `inventory.reserved`, simulates billing, and publishes `payment.completed` (success) or `payment.failed` (failure).
5.  `order-service` consumes the terminal events:
    *   On `payment.completed` -> transitions status to `COMPLETED`.
    *   On `payment.failed` or `inventory.failed` -> transitions status to `FAILED` or `CANCELLED`.
6.  `inventory-service` consumes payment events:
    *   On `payment.completed` -> deducts reserved items from total stock.
    *   On `payment.failed` -> rolls back available stock (releases reservation).

### 3. How do you handle failure resilience and eventual consistency (compensation)?
*   **Compensation Logic**: If payment fails downstream, we publish a `payment.failed` event. The `inventory-service` consumes this and executes a database query to release the reserved items, restoring the `available` stock to its original state.
*   **Message Retries & Backoff**: If a consumer throws an unexpected error (e.g. database connection hiccup), the shared queue handler retries processing up to 3 times with a linear backoff delay.
*   **Poison-Pill Handling (Dead Lettering)**: If the message fails after 3 attempts, we reject it without requeuing (`nack(requeue: false)`). This prevents a malformed payload (poison pill) from blocking the queue indefinitely. The message can optionally be routed to a Dead Letter Exchange (DLX) for manual inspection.
*   **Idempotent Consumers**: Because network issues can cause RabbitMQ to deliver a message twice, downstream services keep track of processed transaction IDs. For instance, the `payment-service` checks if a payment has already been logged for a given `orderId` before billing again.

---

## ☸️ Container Orchestration & Infrastructure

### 1. How did you structure your Kubernetes manifests?
*   **Decoupled Workloads**: Each microservice has its own `Deployment` resource specifying the container image, replicas, ports, and env configurations.
*   **VPC Security in K8s (Namespaces)**: Deployed inside the `orderflow` namespace, isolating our services and logs from system workloads.
*   **Stateful Workloads**: PostgreSQL is deployed as a single-replica `StatefulSet` rather than a Deployment. This guarantees stable network identifiers (`postgres-0.postgres`) and manages database state securely using persistent volume claims (PVC) bound to local hostpaths for development.
*   **Service Discovery**: `ClusterIP` services expose microservices internally via DNS (`api-gateway.orderflow.svc.cluster.local`), while `NodePort` or `LoadBalancer` (via Ingress) handles external access.
*   **Ingress Routing**: A single hostless NGINX Ingress resource intercepts external traffic at `/` and forwards it to the `api-gateway` service.

### 2. Why are resource limits and probes critical in production?
*   **Resource Requests & Limits**: We configure `requests` (CPU 50m, Memory 128Mi) to tell the K8s scheduler what resource footprint a pod requires to schedule, and `limits` (CPU 200m, Memory 256Mi) to prevent a single buggy container with a memory leak from exhausting host memory and crashing other pods on the node.
*   **Readiness Probes**: Tells Kubernetes when a pod is ready to accept HTTP traffic. The gateway and services use a `GET /health` endpoint. If a pod is booting and database connections are still initializing, the probe fails, and K8s prevents routing traffic to it, avoiding raw connection errors.
*   **Liveness Probes**: Periodically pings `/health`. If a service enters a deadlocked state or memory leak where it cannot respond, the probe fails, and Kubernetes automatically destroys and recreates the container.

---

## 📊 Centralized Observability & Logging

### 1. How does distributed tracing work without a service mesh?
*   **Correlation ID Propagation**: We use NestJS middleware to intercept incoming HTTP requests and extract or generate an `x-correlation-id` header.
*   **Context Preservation**: Using Node.js's `AsyncLocalStorage`, we store this correlation ID in a thread-safe execution context. When a microservice logs any statement or publishes a message to RabbitMQ, the helper automatically appends the correlation ID to the JSON log or message metadata.
*   **Centralized Querying**: With Grafana Loki, we can search for a single correlation ID `{namespace="orderflow"} |= "CORRELATION_ID"` and see a unified, chronological log stream representing the exact path of that transaction through all 7 microservices.

### 2. How are Prometheus metrics gathered?
*   Each microservice exposes a public-facing `/metrics` endpoint (on port 3000-3006).
*   Prometheus is configured with static scrape targets pointing to the internal service DNS records in the Kubernetes cluster.
*   The Prometheus server scrapes these endpoints every 15 seconds to collect standard HTTP request rates, errors (status code counters), latency histograms, and custom business gauges.

---

## 🛠️ Infrastructure as Code (IaC)

### 1. What is the value of your Terraform configuration?
*   **Reproducible Environments**: It allows spinning up identical dev, staging, or production environments with a single command (`terraform apply`), eliminating manual configuration drift.
*   **Cost-Safe Sandbox**: We created a local `environments/local` folder using the Docker Provider. It allows testing and learning Terraform providers, resource dependencies, inputs, outputs, and state files locally on a development laptop without needing an AWS account or incurring active charges.
*   **Modular Architecture**: Separated the network layout (VPC/Subnets), security groups (firewalls), and compute VMs into clean, reusable modules, allowing us to swap out compute sizes or add database layers easily.
