# Deployment Guide - OrderFlow Cloud

> [!NOTE]
> This deployment guide is a structural roadmap designed for future implementation phases. Once infrastructure scripts are written, this document will contain operational commands.

This document describes how to deploy **OrderFlow Cloud** across various environments, ranging from local developer setups to production-ready Kubernetes environments.

---

## 🛠️ Environment 1: Local Developer Environment (Docker Compose)

The fastest way to run the entire stack locally with Dockerized parity. All microservices build using production-friendly multi-stage builds and compile TypeScript code directly on the Docker container.

### Prerequisites
- **Docker Engine** (v24.0+ recommended)
- **Docker Compose** (v2.0+ recommended)

### Orchestration Commands
All commands should be executed from the `infra/docker` directory:
```bash
cd infra/docker
```

1. **Start the Stack (Build and Run)**:
   Builds the service images from the monorepo context and starts all containerized services in the background:
   ```bash
   docker compose up --build -d
   ```
2. **Verify Running Services**:
   Lists active containers along with their status and health conditions:
   ```bash
   docker compose ps
   ```
3. **Inspect Service Logs**:
   To stream logs from all services or a specific container:
   ```bash
   docker compose logs -f
   # Or for a specific service:
   docker compose logs -f auth-service
   ```
4. **Stop the Stack (Keep Volume Data)**:
   Stops and removes the containers but keeps the databases and broker data intact:
   ```bash
   docker compose down
   ```
5. **Reset the Stack (Wipe Volumes)**:
   Stops all services and deletes the persistent volumes (`orderflow_postgres_data`, `orderflow_rabbitmq_data`). Use this to clear databases and force a full re-initialization of schema scripts:
   ```bash
   docker compose down -v
   ```
6. **Force Rebuild Service Images**:
   If you have updated code and need to rebuild images bypassing Docker build caches:
   ```bash
   docker compose build --no-cache
   ```

### 🗄️ Database Initialization & Sync Warning

1. **Logical Service Databases**:
   During initial container startup, the PostgreSQL image mounts and runs `schema.sql` located at the root of the workspace. This automatically provisions the logical databases (`orderflow_auth`, `orderflow_catalog`, `orderflow_inventory`, `orderflow_order`, `orderflow_payment`, `orderflow_notification`).
2. **Schema Synchronize Warn**:
   > [!WARNING]
   > For ease of local development and rapid prototyping, TypeORM is configured with `synchronize: true` in development mode. When containers boot, TypeORM automatically generates and synchronizes table schemas inside the newly created logical databases.
   > **This setting is highly dangerous for staging/production**. In real environments, `synchronize` must be set to `false`, and database schemas must be managed via explicit SQL migrations or migration-runner scripts.

---

## 🧪 Post-Deployment Verification

Verify the health and functionality of the stack by executing these validation checks:

### 1. Gateway Health Check
Verify the API Gateway proxy routing by pinging the health endpoints of the gateway and microservices:
```bash
# Gateway Health
curl http://localhost:3000/health

# Auth Service Health (Proxied)
curl http://localhost:3000/api/v1/auth/health

# Catalog Service Health (Proxied)
curl http://localhost:3000/api/v1/items/health
```
All should return a `200 OK` JSON response with `status: "OK"`.

### 2. RabbitMQ Console Access
1. Open your browser and navigate to the RabbitMQ Management UI:
   `http://localhost:15672`
2. Log in using the default local credentials:
   - **Username**: `guest`
   - **Password**: `guest`
3. Verify that the exchange `orderflow.events` has been created and queues (e.g. `order-service-queue`, `inventory-service-queue`, etc.) are bound to it.

### 3. Run Choreographed Saga Integration Test
To verify the complete asynchronous Order Saga (Order -> Inventory -> Payment -> Notification), execute these steps:

1. **Register a User**:
   Create a test customer account:
   ```bash
   curl -X POST http://localhost:3000/api/v1/auth/register \
     -H "Content-Type: application/json" \
     -d '{"email": "customer@example.com", "password": "password123", "name": "John Doe"}'
   ```
2. **Login and Retrieve JWT**:
   Authenticate to retrieve the JSON Web Token:
   ```bash
   curl -X POST http://localhost:3000/api/v1/auth/login \
     -H "Content-Type: application/json" \
     -d '{"email": "customer@example.com", "password": "password123"}'
   ```
   Save the returned `accessToken` value.

3. **Initialize Catalog & Inventory (ADMIN Flow)**:
   *Note: In local development, the first user receives ADMIN role.* If you need catalog write access, use the token generated above in the authorization header:
   ```bash
   # Add item to catalog
   curl -X POST http://localhost:3000/api/v1/items \
     -H "Authorization: Bearer <JWT_TOKEN>" \
     -H "Content-Type: application/json" \
     -d '{"id": "item_100", "name": "Wireless Mouse", "description": "Ergonomic 2.4G mouse", "price": 29.99, "sku": "MS-WRL-100", "category": "Electronics"}'
   
   # Confirm stock availability (returns inventory details)
   curl http://localhost:3000/api/v1/inventory/item_100 \
     -H "Authorization: Bearer <JWT_TOKEN>"
   ```

4. **Create Order (Trigger Saga)**:
   Submit an order for `item_100` (defaults to PENDING status):
   ```bash
   curl -X POST http://localhost:3000/api/v1/orders \
     -H "Authorization: Bearer <JWT_TOKEN>" \
     -H "Content-Type: application/json" \
     -d '{"items": [{"itemId": "item_100", "quantity": 1, "priceAtPurchase": 29.99}], "shippingAddress": {"street": "123 Main St", "city": "Metropolis", "country": "USA"}}'
   ```
   Copy the `orderId` from the JSON response.

5. **Verify Event-driven saga states**:
   Wait 1-2 seconds, then query the order status:
   ```bash
   curl http://localhost:3000/api/v1/orders/<ORDER_ID> \
     -H "Authorization: Bearer <JWT_TOKEN>"
   ```
   - The status should be updated to `COMPLETED`.
   - The catalog inventory reserved count will be processed, available stock reduced, and a notification log will exist in notification history.
   - You can verify notification logs by calling `GET http://localhost:3000/api/v1/notifications` (requires JWT token).


---

## 🏗️ Environment 2: Local Kubernetes Environment (Kind / Minikube)

OrderFlow Cloud can be deployed to a local Kubernetes cluster using the raw YAML manifests located in `infra/kubernetes/`. This setup deploys the complete 7-microservice architecture alongside PostgreSQL and RabbitMQ, isolated within the `orderflow` namespace.

---

### 1. Cluster Setup

Choose one of the following local cluster environments:

#### Option A: Kind (Kubernetes in Docker)
1. **Ensure Docker is running** on your host.
2. **Create a Kind cluster** with ingress controller port mappings:
   ```bash
   # Create a cluster using a basic config mapped for HTTP ingress on ports 80/443
   cat <<EOF | kind create cluster --name orderflow-cluster --config=-
   apiVersion: kind.x-k8s.io/v1alpha4
   kind: Cluster
   nodes:
   - role: control-plane
     kubeadmConfigPatches:
     - |
       apiVersion: kubeadm.k8s.io/v1beta3
       kind: ClusterConfiguration
       metadata:
         name: config
       apiServer:
         extraArgs:
           enable-admission-plugins: NodeRestriction,MutatingAdmissionWebhook,ValidatingAdmissionWebhook
     extraPortMappings:
     - containerPort: 80
       hostPort: 80
       protocol: TCP
     - containerPort: 443
       hostPort: 443
       protocol: TCP
   EOF
   ```
3. **Install NGINX Ingress Controller for Kind**:
   ```bash
   kubectl apply -f https://raw.githubusercontent.com/kubernetes/ingress-nginx/main/deploy/static/provider/kind/deploy.yaml
   ```
   Wait for the ingress controller pods to become ready:
   ```bash
   kubectl wait --namespace ingress-nginx --for=condition=ready pod --selector=app.kubernetes.io/component=controller --timeout=90s
   ```

#### Option B: Minikube
1. **Start Minikube** with default driver and configurations:
   ```bash
   minikube start --cpus=4 --memory=8192
   ```
2. **Enable Ingress addon**:
   ```bash
   minikube addons enable ingress
   ```

---

### 2. Build & Load Application Images

Since Kubernetes retrieves images from container registries, you must build the images locally and load them into your cluster before deploying the manifests.

1. **Build the microservice Docker images**:
   Navigate to the repository root and build all images using the Compose definitions or standard Docker commands:
   ```bash
   # Option 1: Build using Docker Compose
   cd infra/docker
   docker compose build
   cd ../kubernetes
   
   # Option 2: Build manually using Docker
   docker build -t orderflow-api-gateway:latest -f apps/api-gateway/Dockerfile .
   docker build -t orderflow-auth-service:latest -f apps/auth-service/Dockerfile .
   docker build -t orderflow-catalog-service:latest -f apps/catalog-service/Dockerfile .
   docker build -t orderflow-inventory-service:latest -f apps/inventory-service/Dockerfile .
   docker build -t orderflow-order-service:latest -f apps/order-service/Dockerfile .
   docker build -t orderflow-payment-service:latest -f apps/payment-service/Dockerfile .
   docker build -t orderflow-notification-service:latest -f apps/notification-service/Dockerfile .
   ```

2. **Load the images into your cluster**:
   - **For Kind**:
     ```bash
     kind load docker-image orderflow-api-gateway:latest --name orderflow-cluster
     kind load docker-image orderflow-auth-service:latest --name orderflow-cluster
     kind load docker-image orderflow-catalog-service:latest --name orderflow-cluster
     kind load docker-image orderflow-inventory-service:latest --name orderflow-cluster
     kind load docker-image orderflow-order-service:latest --name orderflow-cluster
     kind load docker-image orderflow-payment-service:latest --name orderflow-cluster
     kind load docker-image orderflow-notification-service:latest --name orderflow-cluster
     ```
   - **For Minikube**:
     ```bash
     minikube image load orderflow-api-gateway:latest
     minikube image load orderflow-auth-service:latest
     minikube image load orderflow-catalog-service:latest
     minikube image load orderflow-inventory-service:latest
     minikube image load orderflow-order-service:latest
     minikube image load orderflow-payment-service:latest
     minikube image load orderflow-notification-service:latest
     ```
     *(Note: Alternatively, you can run `eval $(minikube docker-env)` on your host terminal before building the images, which will compile them directly inside Minikube's Docker daemon, skipping the load step).*

---

### 3. Deploy Kubernetes Manifests

You can deploy the manifests sequentially using `kubectl` or via the automated PowerShell script on Windows.

#### Option A: Manual Deployment via `kubectl`
All commands are run from the `infra/kubernetes` directory:
```bash
# 1. Create Namespace
kubectl apply -f namespace.yaml

# 2. Configure Environment (ConfigMaps & Secrets)
kubectl apply -f configmaps.yaml

# Copy secrets template and apply it
cp secrets.example.yaml secrets.yaml
# (Edit secrets.yaml to modify placeholders if needed)
kubectl apply -f secrets.yaml

# 3. Start Infrastructure (Postgres & RabbitMQ)
kubectl apply -f postgres.yaml
kubectl apply -f rabbitmq.yaml

# Wait for databases & message broker to be ready before deploying apps
kubectl wait --namespace orderflow --for=condition=ready pod --selector=app=postgres --timeout=60s
kubectl wait --namespace orderflow --for=condition=ready pod --selector=app=rabbitmq --timeout=60s

# 4. Deploy Microservices
kubectl apply -f apps/

# 5. Deploy Ingress Controller
kubectl apply -f ingress.yaml
```

#### Option B: Automated Deployment (PowerShell - Windows)
Run the automated deployment script from the `infra/kubernetes` directory:
```powershell
.\deploy.ps1
```
The script will automatically create the namespace, apply configurations, copy/apply secrets, deploy postgres and rabbitmq, wait for startup, apply all service workloads, and deploy the ingress.

---

### 4. Verification and Cluster Inspection

1. **Verify Pod Status**:
   Verify that all pods in the `orderflow` namespace are running and healthy (Wait 1-2 minutes for all to transition):
   ```bash
   kubectl get pods -n orderflow
   ```
   All pods should show `Running` status and `1/1` (or `2/2` for StatefulSets) in the `READY` column.

2. **Inspect Infrastructure Services**:
   - Check PostgreSQL StatefulSet status:
     ```bash
     kubectl get statefulset -n orderflow
     ```
   - Check PVCs to confirm persistent volume bindings:
     ```bash
     kubectl get pvc -n orderflow
     ```

3. **Check Logs and Lifecycle Events**:
   If a pod fails to start, check its logs or events:
   ```bash
   # View logs of order-service
   kubectl logs -n orderflow -l app=order-service --tail=50
   
   # View system lifecycle events in the namespace (useful for scheduling errors)
   kubectl get events -n orderflow --sort-by='.metadata.creationTimestamp'
   ```

---

### 5. Interacting with the Application

1. **Accessing via Ingress**:
   If your Ingress controller is active (e.g. via Kind Ingress configuration or Minikube IP routing), you can connect directly to the API Gateway at `http://localhost/` or the cluster IP:
   ```bash
   curl http://localhost/health
   ```
   *Optional Host-based Routing*: If you want to use `http://orderflow.local/`, uncomment the `host: orderflow.local` lines in `ingress.yaml`, reapply it (`kubectl apply -f ingress.yaml`), and map the hostname to localhost/cluster IP inside your host's hosts file (`/etc/hosts` or `C:\Windows\System32\drivers\etc\hosts`):
   ```text
   127.0.0.1  orderflow.local
   ```

2. **Accessing via Port-Forwarding (Local Fallback)**:
   If NGINX Ingress controller is not installed or configured, port-forward the API Gateway service directly to your host:
   ```bash
   kubectl port-forward svc/api-gateway 3000:3000 -n orderflow
   ```
   Now you can execute all Curl/API tests against `http://localhost:3000/`.

3. **Accessing RabbitMQ Management Portal**:
   Port-forward the RabbitMQ console internally to access the dashboard on your host:
   ```bash
   kubectl port-forward svc/rabbitmq 15672:15672 -n orderflow
   ```
   Open `http://localhost:15672` in your browser (Credentials: `guest` / `guest`).

---

### 6. Safely Resetting Resources

To delete all deployed resources and start fresh, run:
```bash
# Delete all resources by applying directories with delete command
kubectl delete -f infra/kubernetes/apps/ -n orderflow
kubectl delete -f infra/kubernetes/ -n orderflow
```
*(Note: Deleting the namespace itself will cascade delete all associated pods, configs, services, and secrets: `kubectl delete ns orderflow`).*

---

## 🔗 Environment 3: CI/CD Deployment & Automated Pipelines

OrderFlow Cloud integrates automated workflows with GitHub Actions to orchestrate the validation, containerization, and publishing phases of development.

### 1. Continuous Integration (CI) Flow

Whenever code is pushed or a pull request is created against `main`, the CI workflow (`.github/workflows/ci.yml`) executes the following operations:
1. **Checkout**: Checks out the code repository.
2. **Environment Provisioning**: Sets up Node.js v20 with built-in caching for `npm` dependency layers.
3. **Dependency Resolution**: Runs `npm ci` to cleanly install dependencies.
4. **Code Quality**: Runs `npm run lint` to enforce ESLint formatting and coding standards.
5. **Unit Verification**: Executes Jest unit tests (`npm run test`) to verify code health, centering on utility packages such as `@orderflow/common`.
6. **Workspace Compilation**: Runs `npm run build` to verify typescript compilation across all app workspaces and shared packages.

### 2. Docker Publishing Flow & Registry (GHCR)

The CD pipeline (`.github/workflows/docker-publish.yml`) handles compiling production-ready container images:
- **Triggers**: Automates on push to the `main` branch, pushes of tag releases matching `v*`, or manual run triggers (`workflow_dispatch`).
- **Permissions**: Specifically configured with `contents: read` and `packages: write` permissions to allow image pushes.
- **Matrix Compilation**: Spins up parallel matrix builders to compile images for all **7 microservices** concurrently:
  - `api-gateway`
  - `auth-service`
  - `catalog-service`
  - `inventory-service`
  - `order-service`
  - `payment-service`
  - `notification-service`
- **Build Context**: Builds are initiated from the root context (`.`) to properly resolve Node workspaces and import packages (like `@orderflow/common`).
- **Secure Authentication**: Automatically authenticates with **GitHub Container Registry (GHCR)** at `ghcr.io` via the workspace-scoped `secrets.GITHUB_TOKEN` credentials.

### 3. Image Tagging Strategy

Images published to GHCR are systematically tagged:
- **`sha-<commit-hash>`** (e.g., `ghcr.io/owner/repo/orderflow-auth-service:sha-a87f54c1...`): The immutable git commit SHA tag. Recommended for production pinning.
- **`main`** (e.g., `ghcr.io/owner/repo/orderflow-auth-service:main`): The rolling tag representing the latest codebase state of the primary branch.
- **`v<semver>`** (e.g., `ghcr.io/owner/repo/orderflow-auth-service:v1.0.0`): Dedicated semantic tags generated when git tags matching `v*` are pushed.

### 4. Manifest Image Referencing & Updates

To direct your Kubernetes cluster to run these published GHCR images instead of local development images:
1. Open the application manifests under `infra/kubernetes/apps/`.
2. Locate the `image` field in the deployment specifications.
3. Modify the tag reference to target your GHCR registry. For example, in `infra/kubernetes/apps/auth-service.yaml`:
   ```yaml
   spec:
     containers:
       - name: auth-service
         image: ghcr.io/<github-owner-lowercase>/<github-repo-lowercase>/orderflow-auth-service:sha-a87f54c1...
   ```
4. Apply the updated manifest to trigger a rolling update:
   ```bash
   kubectl apply -f infra/kubernetes/apps/auth-service.yaml -n orderflow
   ```

### 5. Automated Cloud Deployment Setup (Optional / Future Use)

- **Why Local Deployments Remain Manual**:
  Local development clusters (like Kind or Minikube) run inside private virtual networks or Docker hypervisors on your local development machine. Public GitHub Actions runners cannot access these local environments. Therefore, deploying to local environments remains a manual action.
- **Transitioning to Cloud Kubernetes (Remote)**:
  To deploy the stack automatically to a public cloud Kubernetes provider (such as DigitalOcean DOKS, AWS EKS, Google GKE, or Microsoft AKS):
  1. Store the cloud cluster credentials in GitHub Secrets as `KUBECONFIG`.
  2. The manual deployment pipeline (`.github/workflows/deploy.yml`) is provided as a structured placeholder. When triggered, it logs into the remote cluster and updates deployment images using standard commands:
     ```bash
     kubectl set image deployment/auth-service auth-service=ghcr.io/<owner>/<repo>/orderflow-auth-service:<tag> -n orderflow
     ```

---

## 📊 Environment 4: Observability (Prometheus, Grafana, Loki, Promtail)

OrderFlow Cloud includes a production-inspired local observability stack deployed directly within the cluster namespace.

### 1. Deployment
To deploy the entire monitoring stack, run the following from the root directory:
```bash
kubectl apply -f infra/kubernetes/monitoring/
```
Verify that all monitoring pods start up successfully:
```bash
kubectl get pods -n orderflow -l app=prometheus
kubectl get pods -n orderflow -l app=loki
kubectl get pods -n orderflow -l app=promtail
kubectl get pods -n orderflow -l app=grafana
```

### 2. How Prometheus Scrapes Services
Prometheus is configured via `infra/kubernetes/monitoring/prometheus.yaml` to scrape metrics service-internally. It uses static targets pointing to the internal Kubernetes service DNS names in the `orderflow` namespace:
- `api-gateway:3000`
- `auth-service:3001`
- `catalog-service:3002`
- `inventory-service:3003`
- `order-service:3004`
- `payment-service:3005`
- `notification-service:3006`

Metrics endpoints are **not** routed publicly through the API Gateway, ensuring system internals remain secure and isolated.

### 3. Port-Forwarding Grafana & Prometheus
To access the dashboards on your host browser, port-forward the services:

- **Grafana**:
  ```bash
  kubectl port-forward svc/grafana 3000:3000 -n orderflow
  ```
  Open `http://localhost:3000` (Default Credentials: Username `admin`, Password `admin`).

- **Prometheus UI (Raw Queries)**:
  ```bash
  kubectl port-forward svc/prometheus 9090:9090 -n orderflow
  ```
  Open `http://localhost:9090`.

- **Accessing a Service Metrics Endpoint Directly**:
  ```bash
  kubectl port-forward svc/auth-service 3001:3001 -n orderflow
  ```
  Hit `http://localhost:3001/metrics` to verify raw Prometheus outputs.

### 4. Querying Logs in Grafana / Loki
To explore central log streams:
1. Open Grafana and click the **Explore** tab.
2. Select the **Loki** datasource.
3. Query logs using LogQL. For example, to filter by service name:
   `{namespace="orderflow", app="order-service"}`
4. To track a single request across multiple services, find the `x-correlation-id` in response headers and search globally:
   `{namespace="orderflow"} |= "CORRELATION_ID_HERE"`

### 5. Grafana Dashboard Panels Explained
Our pre-loaded dashboard **OrderFlow Cloud Observability** contains the following panels:
- **Service Health Status**: A Gauge showing if services are healthy (value `1` represents running and active).
- **HTTP Request Volume (Rate)**: Timeseries graph showing the throughput of incoming HTTP requests per second for each microservice.
- **HTTP Error Rate (Status >= 400)**: Spikes in this panel indicate HTTP failures, categorized by service.
- **p95 Response Latency (Seconds)**: A latency indicator tracking slow operations (e.g. database locks or network delays) at the 95th percentile.
- **Total Orders: Created vs Failed**: Compares successfully created orders (`orderflow_orders_created_total`) against cancelled or failed orders (`orderflow_orders_failed_total`).
- **Payments Completed**: Counts payments completed successfully through Stripe simulator.
- **Inventory Reservation Failures**: Monitors inventory depletion rates by tracking stock failures.
- **Service Log Stream**: Live Loki logs filtered to the `orderflow` namespace.

---

## 🛠️ Environment 5: Infrastructure as Code (Terraform)

This project contains **Terraform** configurations to automate resource provisioning. It provides a local sandbox environment using Docker and an optional AWS deployment example.

### ⚠️ Cost Safety & Warnings
*   AWS environments can incur real charges. Never leave resources running when not in use.
*   High-cost resources (EKS, NAT Gateways) are disabled by default. EKS is documented as a future-upgrade placeholder under `modules/eks/`.
*   Always inspect planned changes with `terraform plan` first.
*   Tear down all resources using `terraform destroy` when your tests are finished.

### Option A: Local Sandbox (Docker Provider)
Use this environment to run Terraform locally without any cloud account or billing risks. It provisions a Docker network, PostgreSQL database, and RabbitMQ container.

1.  **Navigate to the local environment directory**:
    ```bash
    cd infra/terraform/environments/local
    ```
2.  **Initialize the Docker provider plugin**:
    ```bash
    terraform init
    ```
3.  **Validate the configuration syntax**:
    ```bash
    terraform validate
    ```
4.  **Perform a dry run to inspect changes**:
    ```bash
    terraform plan
    ```
5.  **Provision the local containers**:
    ```bash
    terraform apply -auto-approve
    ```
    *Note: This creates containers `orderflow-postgres-tf` and `orderflow-rabbitmq-tf` on network `orderflow-network-tf` and automatically loads `schema.sql`.*
6.  **Tear down the local sandbox**:
    ```bash
    terraform destroy -auto-approve
    ```

### Option B: AWS Dev Environment (VPC & EC2 VM)
Provisions a secure VPC, routing rules, security groups, and an EC2 VM instance pre-installed with Docker, Docker Compose, and a single-node k3s cluster.

1.  **Configure AWS credentials**: Ensure your AWS CLI is authenticated (`aws configure`).
2.  **Navigate to the dev environment directory**:
    ```bash
    cd infra/terraform/environments/dev
    ```
3.  **Initialize the AWS provider plugins**:
    ```bash
    terraform init
    ```
4.  **Copy the variables configuration file**:
    ```bash
    cp terraform.tfvars.example terraform.tfvars
    ```
5.  **Edit `terraform.tfvars`**: Customize parameters such as `aws_region` and your EC2 `key_name` (SSH key pair already created in your AWS Console).
6.  **Verify the planned resources**:
    ```bash
    terraform plan
    ```
7.  **Provision the cloud stack**:
    ```bash
    terraform apply
    ```
8.  **SSH into the EC2 instance**: Get the output IP address `vm_public_ip` and run:
    ```bash
    ssh -i /path/to/your/key.pem ubuntu@<vm_public_ip>
    ```
9.  **Tear down AWS resources**:
    ```bash
    terraform destroy
    ```


