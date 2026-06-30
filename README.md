# OrderFlow Cloud 🚀

OrderFlow Cloud is a cloud-native, production-grade distributed order processing platform. It implements a generic, highly scalable order fulfillment workflow that can be adapted to e-commerce checkout, food delivery, digital goods delivery, SaaS subscription lifecycles, or internal procurement pipelines.

This repository serves as a showcase of modern microservices architecture, event-driven design patterns, container orchestration, observability frameworks, and Infrastructure-as-Code (IaC) principles.

---

## 🏗️ Architecture & Component Overview

OrderFlow Cloud operates on a hybrid synchronous-asynchronous architecture:
1.  **Synchronous REST APIs** are used for client-facing operations like authenticating users, browsing catalogs, and submitting order requests.
2.  **Asynchronous Events** (via RabbitMQ topic exchanges) drive downstream operations like inventory reservation, payment processing, and notification delivery to guarantee eventual consistency, loose coupling, and system resilience.

### Architecture Topology

```text
                     +---------------------------------------+
                     |             Client (REST)             |
                     +---------------------------------------+
                                         |
                                         v
                     +---------------------------------------+
                     |        API Gateway (Port 3000)        |
                     +---------------------------------------+
                                         |
            +----------------------------+----------------------------+
            | (REST)                     | (REST)                     | (REST)
            v                            v                            v
  +------------------+         +------------------+         +------------------+
  |   Auth Service   |         | Catalog Service  |         |  Order Service   |
  |    (Port 3001)   |         |    (Port 3002)   |         |    (Port 3004)   |
  +------------------+         +------------------+         +------------------+
            |                            |                            |
      [PostgreSQL]                 [PostgreSQL]                 [PostgreSQL]
            |                            |                            |
            |                            |                            | (Publish: order.created)
            |                            |                            v
            |                            |                  ====================
            |                            |                  RabbitMQ Exchange
            |                            |                  (orderflow.events)
            |                            |                  ====================
            |                            |                            |
            |                            |                            +------------------------+
            |                            | (Consume: order.created)   |                        | (Consume: order.created)
            |                            v                            |                        v
            |                  +------------------+                   |              +------------------+
            |                  |Inventory Service | <-----------------+              | Notification Svc |
            |                  |    (Port 3003)   | (Publish: inventory.reserved)    |    (Port 3006)   |
            |                  +------------------+                                  +------------------+
            |                            |                                                     |
            |                      [PostgreSQL]                                           [PostgreSQL]
            |                            |                                                     ^
            |                            | (Consume: inventory.reserved)                       |
            |                            v                                                     |
            |                  +------------------+                                            |
            +----------------> | Payment Service  | -------------------------------------------+
               (Validate JWT)  |    (Port 3005)   | (Publish: payment.completed / failed)
                               +------------------+
                                         |
                                   [PostgreSQL]
```

### Microservices Catalog

*   **API Gateway** (`apps/api-gateway`): Unified entry point. Manages reverse-proxy routing, rate limiting, and global request correlation ID generation.
*   **Auth Service** (`apps/auth-service`): Handles identity profiles, bcrypt-based password hashing, JWT token issue/verification, and role checks.
*   **Catalog Service** (`apps/catalog-service`): Manages item listings and prices. Writes require the `ADMIN` role.
*   **Inventory Service** (`apps/inventory-service`): Manages stock levels, handles reservations, and processes stock deductions.
*   **Order Service** (`apps/order-service`): Manages order lifecycles and maintains transaction state machines.
*   **Payment Service** (`apps/payment-service`): Simulates payment processing and validates transaction completion.
*   **Notification Service** (`apps/notification-service`): Audits notification dispatch logs for customer communication events.

---

## 🛠️ Core Tech Stack

*   **Runtime & Logic**: Node.js (v20), NestJS, TypeScript, TypeORM.
*   **Databases**: PostgreSQL (Separate database instance per service to ensure data isolation).
*   **Messaging**: RabbitMQ (AMQP Topic exchanges, durable queues).
*   **Containerization**: Docker, multi-stage alpine Dockerfiles, Docker Compose.
*   **Orchestration**: Kubernetes (Deployments, StatefulSets, Services, ConfigMaps, Secrets, Ingress).
*   **Observability**: Prometheus (metrics scraping), Grafana (visual dashboards), Loki & Promtail (JSON structured logs).
*   **IaC Automation**: Terraform (Docker and AWS providers).
*   **CI/CD Pipeline**: GitHub Actions.

---

## 📂 Repository Structure

The project uses a monorepo structure designed for clean separation of concerns:

```text
orderflow-cloud/
  .github/
    workflows/              # GitHub Actions CI/CD pipelines
  apps/
    api-gateway/            # Gateway reverse-proxy and rate limiting
    auth-service/           # Identity and authentication service
    catalog-service/        # Product catalog listings
    inventory-service/      # Inventory stock management
    order-service/          # Core order lifecycle controller
    payment-service/        # Simulated transaction processor
    notification-service/   # Customer notification recorder
  packages/
    common/                 # Shared middleware, guards, and AsyncLocalStorage context
  infra/
    docker/                 # Dockerfiles and docker-compose configurations
    kubernetes/             # Kubernetes deployments and ingress manifests
      monitoring/           # Prometheus, Grafana, Loki, and Promtail manifests
    terraform/              # Infrastructure-as-Code automation scripts
      environments/         # Environment specific configurations (local, dev)
      modules/              # Reusable modules (network, security, compute)
  docs/
    architecture.md         # Extended architecture design patterns
    api-contracts.md        # API endpoints specifications
    event-contracts.md      # RabbitMQ messaging payloads
    deployment-guide.md     # Setup manuals for all environments
    troubleshooting.md      # Operational runbooks and diagnostic logs
    resume-bullets.md       # Pre-written resume bullet points
    interview-guide.md      # Q&A system design preparation guide
    final-checklist.md      # Comprehensive task-by-phase completion report
    screenshots/            # Folder placeholder for architecture & dashboard images
  README.md                 # Main workspace documentation
```

---

## 🚀 Completed Implementation Phases

*   **Phase 1: Local Backend Foundation**: Monorepo workspaces, NestJS HTTP servers, and API Gateway reverse proxying.
*   **Phase 2: DB Integration & Authenticity**: Separate PostgreSQL databases, TypeORM models, bcrypt hashing, and JWT roles-based guards.
*   **Phase 3: Event-Driven Integration (RabbitMQ)**: Topic exchange events, linear backoff retries, poison-pill dead lettering, and eventually consistent rollbacks.
*   **Phase 4: Dockerization and Docker Compose**: Multi-stage Node Alpine builds, database init mounting, and startup health check dependencies.
*   **Phase 5: Kubernetes Deployment**: StatefulSets, ConfigMaps, Secrets, resource constraints, health probes, Ingress, and deployment scripting.
*   **Phase 6: GitHub Actions CI/CD**: Parallel Matrix container builds, lint checks, Jest tests, and image publishing to GitHub Container Registry (GHCR).
*   **Phase 7: Observability**: Structured JSON logging, correlation ID tracing via AsyncLocalStorage, Prometheus metrics endpoint scraping, and Loki log aggregator.
*   **Phase 8: Terraform IaC & Polish**: Automated modules (VPC, SG, EC2 with Docker/k3s user_data), local Docker IaC sandbox, and interview guides.

---

## 🛠️ Getting Started

### 🐋 Option 1: Docker Compose (Recommended Local Setup)

The fastest way to spin up the entire application stack including PostgreSQL and RabbitMQ.

1.  **Navigate to the Docker infrastructure directory**:
    ```bash
    cd infra/docker
    ```
2.  **Build and launch all containers**:
    ```bash
    docker compose up --build -d
    ```
3.  **Confirm container health**:
    ```bash
    docker compose ps
    ```
    Wait until all microservices report a `healthy` status.
4.  **Stop and clean up containers**:
    ```bash
    docker compose down -v
    ```

*Note on Database Init:* On first startup, `schema.sql` at the root is mounted to initialize logical databases. TypeORM `synchronize: true` is enabled only in local developer settings.

---

### 💻 Option 2: Native Node.js Development

Best for debugging individual microservices on your host machine.

1.  **Run RabbitMQ and PostgreSQL containers**:
    ```bash
    # RabbitMQ
    docker run -d --name rabbitmq -p 5672:5672 -p 15672:15672 rabbitmq:3-management
    # PostgreSQL
    docker run -d --name postgres -p 5432:5432 -e POSTGRES_PASSWORD=postgres postgres:15
    ```
2.  **Initialize logical databases**: Connect to your database instance and run the database creation commands inside `schema.sql`.
3.  **Install dependencies**:
    ```bash
    npm install
    ```
4.  **Build shared libraries**:
    ```bash
    npm run build
    ```
5.  **Start all services in development mode**:
    ```bash
    npm run start:dev:all
    ```

---

### ☸️ Option 3: Local Kubernetes (Kind / Minikube)

Deploys the complete architecture inside a local Kubernetes cluster.

1.  **Build and load images**:
    ```bash
    cd infra/docker
    docker compose build
    cd ../kubernetes
    # Kind
    kind load docker-image orderflow-api-gateway:latest --name orderflow-cluster
    # Minikube
    minikube image load orderflow-api-gateway:latest
    ```
2.  **Run the deploy script**:
    *   **Windows**: Run `.\deploy.ps1` in PowerShell.
    *   **Linux/macOS**: Sequentially apply manifests under `namespace.yaml`, `configmaps.yaml`, `secrets.yaml`, `postgres.yaml`, `rabbitmq.yaml`, `apps/`, and `ingress.yaml` (see [Deployment Guide](docs/deployment-guide.md)).
3.  **Verify cluster pods**:
    ```bash
    kubectl get pods -n orderflow
    ```

---

### 🧱 Option 4: Infrastructure as Code (Terraform)

Deploys the automation infrastructure configurations.

> [!NOTE]
> The local Terraform sandbox uses Docker to provision networks and databases without cloud charges. AWS deployment configurations provision a VPC, security groups, and an EC2 instance. EKS cluster deployments are documented as future-use blueprints only.

1.  **Navigate to the local sandbox folder**:
    ```bash
    cd infra/terraform/environments/local
    ```
2.  **Initialize & apply**:
    ```bash
    terraform init
    terraform apply -auto-approve
    ```
3.  **Verify & destroy**:
    ```bash
    docker ps | grep tf
    terraform destroy -auto-approve
    ```
    *(See [Terraform README](infra/terraform/README.md) for AWS configurations and warnings).*

---

## 🧪 Asynchronous Saga Demo Script

Observe how OrderFlow Cloud processes transaction lifecycles and compensatory rollbacks.

### 1. Success Path (PENDING -> COMPLETED)
1.  **Register a Customer**:
    ```bash
    curl -X POST http://localhost:3000/api/v1/auth/register -H "Content-Type: application/json" -d '{"email": "user@test.com", "password": "password123", "name": "Alice"}'
    ```
2.  **Login to get JWT**:
    ```bash
    curl -X POST http://localhost:3000/api/v1/auth/login -H "Content-Type: application/json" -d '{"email": "user@test.com", "password": "password123"}'
    ```
    *Copy the returned `accessToken`.*
3.  **Create Catalog Item (ADMIN flow)**:
    First user registered gets the `ADMIN` role. Add an item:
    ```bash
    curl -X POST http://localhost:3000/api/v1/items -H "Authorization: Bearer <TOKEN>" -H "Content-Type: application/json" -d '{"id": "mouse_1", "name": "Logitech Mouse", "description": "Wireless mouse", "price": 49.99, "sku": "MS-LOG-1", "category": "Electronics"}'
    ```
4.  **Submit Order (Triggers Saga)**:
    ```bash
    curl -X POST http://localhost:3000/api/v1/orders -H "Authorization: Bearer <TOKEN>" -H "Content-Type: application/json" -d '{"items": [{"itemId": "mouse_1", "quantity": 1, "priceAtPurchase": 49.99}], "shippingAddress": {"street": "123 Broadway", "city": "NYC", "country": "USA"}}'
    ```
    The gateway responds immediately with status `PENDING`.
5.  **Query Order Status**:
    Wait 1-2 seconds and check the order status:
    ```bash
    curl http://localhost:3000/api/v1/orders/<ORDER_ID> -H "Authorization: Bearer <TOKEN>"
    ```
    The status has asynchronously updated to `COMPLETED`. Available stock of `mouse_1` has decreased, and order success notifications are dispatched.

### 2. Payment Failure Rollback Path (PENDING -> FAILED)
Submit a purchase request where the total order value is exactly `999.99`. The payment service will fail the transaction, trigger a rollback event, and inventory will release the reserved item. Verify that order status updates to `FAILED` and available stock returns to its initial value.

---

## 📊 Centralized Observability

OrderFlow Cloud integrates a comprehensive monitoring stack. Run `kubectl apply -f infra/kubernetes/monitoring/` and port-forward the services:

*   **Grafana** (`http://localhost:3000`): View the **OrderFlow Cloud Observability** dashboard showing:
    *   *Service Health*: Active target statuses.
    *   *HTTP Metrics*: Request rates, error rates (HTTP >= 400), and p95 latencies.
    *   *Business Metrics*: Orders created, payment completions, and stock check failures.
*   **Grafana Loki**: Under Grafana's Explore tab, select the Loki source and query logs using LogQL. Search by Correlation ID to trace a transaction across all 7 services.
*   **Prometheus** (`http://localhost:9090`): Raw Prometheus query UI.

---

## 🏁 Final Checklist

Verify your implementation health by referring to the [Final Checklist](docs/final-checklist.md).

---

## 🔮 Future Upgrades

The following features represent architectural enhancements that can be introduced as next steps:
*   **Helm Charts**: Standardizing Kubernetes resource deployments using template packaging.
*   **OpenTelemetry + Jaeger**: Transitioning correlation ID logs into full distributed tracing graphs.
*   **Redis Caching**: Introducing a cache layer in the catalog service to optimize item reads.
*   **Horizontal Pod Autoscalers (HPA)**: Configuring pod scaling using CPU/Memory metrics.
*   **Canary Deployments**: Implementing traffic splitting (e.g. 90/10) via Nginx Ingress or Istio service meshes.
*   **Keycloak / OIDC**: Upgrading the custom `auth-service` to a standards-based OAuth2/OIDC identity platform.
*   **AWS EKS and RDS Infrastructure**: Transitioning VM hosts into managed EKS clusters and RDS databases as described in the EKS module (`infra/terraform/modules/eks/`).
*   **Chaos Engineering**: Running tests using Chaos Mesh to simulate database or network failures.

---

## 📄 License
This project is open-source and licensed under the MIT License.
