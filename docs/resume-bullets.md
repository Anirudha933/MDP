# Resume Bullet Points - OrderFlow Cloud

These bullet points are designed to help you showcase your experience building **OrderFlow Cloud** on your resume. They highlight architectural decisions, technical implementation details, and modern infrastructure-as-code and observability patterns.

Choose and adapt these bullets to fit your level of experience and the specific jobs you are targeting.

---

## 🏗️ Architecture & Backend Engineering

*   **Built a cloud-native distributed order processing platform** composed of 7 specialized NestJS microservices and a shared library (`@orderflow/common`), achieving loose decoupling of business domains.
*   **Implemented path-based routing** and token offloading at the **API Gateway** level, centralizing JWT verification and correlation ID propagation.
*   **Established strict data isolation** across service domains by enforcing a **Database-per-Service** model with separate PostgreSQL databases, preventing schema dependencies.
*   **Architected a high-throughput REST API** ecosystem featuring fully documented schema contracts, paginated listing endpoints, and global exception filters.

---

## 📢 Asynchronous & Event-Driven Systems

*   **Implemented a Choreographed Saga Pattern** utilizing **RabbitMQ** topic exchanges to orchestrate a multi-step order fulfillment workflow, achieving eventually consistent states.
*   **Engineered data resilience and recovery flows** by designing compensatory rollback logic (`inventory.rollback` and `payment.failed`) triggered upon downstream failures.
*   **Designed structured event contracts** and custom event envelopes including unique correlation IDs and origin timestamps to enable distributed tracing of asynchronous processes.
*   **Configured robust RabbitMQ queue topologies** utilizing linear backoff retry strategies (3 attempts) and poison-pill rejection (`nack(requeue: false)`) to prevent message locks.
*   **Integrated database idempotency checks** across downstream microservices to handle duplicate message deliveries gracefully.

---

## 🌐 DevOps & Infrastructure Automation

*   **Containerized all 7 microservices** using multi-stage **Dockerfiles** built from a unified monorepo context, achieving minimal container sizes using Node Alpine bases.
*   **Deployed the stack to local Kubernetes** (Kind/Minikube) utilizing raw manifests (Deployments, ClusterIP services, Ingress routing, ConfigMaps, and Secrets), securing workloads with resource requests and limits.
*   **Configured PostgreSQL as a StatefulSet** with persistent volumes (PVC) and dynamically initialized logical databases on boot using entrypoint scripting.
*   **Designed modular Terraform IaC configurations** for local Docker infrastructure sandbox and optional AWS deployment (VPC, subnets, security groups, and an EC2 instance bootstrapped with Docker and k3s).

---

## 📊 Observability & CI/CD

*   **Added observability infrastructure** using **Prometheus** metrics scraping, **Grafana** dashboards, and **Loki** centralized log aggregation.
*   **Configured structured JSON logging** with AsyncLocalStorage context propagation to track and search request flows globally via correlation ID headers.
*   **Customized Grafana dashboards** to monitor service metrics including p95 latencies, request rates, HTTP error rates, and custom business metrics (orders created, failures, payment completions).
*   **Automated CI/CD pipelines** using **GitHub Actions**, validating code pushes and pull requests via linting, unit testing, workspace builds, and multi-image matrix Docker publishing to **GitHub Container Registry (GHCR)**.
