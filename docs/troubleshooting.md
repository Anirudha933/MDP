# Troubleshooting Guide - OrderFlow Cloud

> [!NOTE]
> This troubleshooting guide is a runtime guide outlining strategies for debugging, centralized logs, metrics, and operations. As the project codebase is implemented, specific failure symptoms and resolution scripts will be updated here.

This document lists procedures for diagnosing and resolving operational issues in the **OrderFlow Cloud** ecosystem.

---

## 🔍 Observability Stack Reference

Use these entrypoints to begin diagnosing issues:

- **Grafana Dashboards**: `http://localhost:3000` (Default local development URL)
- **Prometheus UI**: `http://localhost:9090` (Raw metric queries)
- **RabbitMQ Admin Portal**: `http://localhost:15672` (Credentials: `guest` / `guest` locally)

---

## 📊 Runbook 1: Querying Centralized Logs (Grafana Loki)

All services stream logs to `stdout` in structured JSON format. Promtail collects these logs from Kubernetes, parses them, and pushes them to Loki.

### Diagnostic Queries
In the Grafana "Explore" tab, set your data source to **Loki** and use LogQL:

- **View logs for a specific service**:
  ```logql
  {namespace="orderflow", app="order-service"}
  ```
- **Track a request or saga across all microservices (Correlation Tracing)**:
  Extract the `x-correlation-id` from the API response headers or search for a correlation ID globally in the log stream:
  ```logql
  {namespace="orderflow"} |= "c1a938c8-f80e-473d-9d41-5ab60a4f5c22"
  ```
- **Filter errors and view stack traces**:
  ```logql
  {namespace="orderflow"} |= `"level":"error"`
  # Parse JSON structure to filter by level
  {namespace="orderflow"} | json | level="error"
  ```

---

## ⚡ Common Failure Scenarios & Mitigations

### 1. Service Down
- **Symptom**: Requests to an endpoint (e.g. `POST /api/v1/orders`) fail immediately with `502 Bad Gateway` or `504 Gateway Timeout`.
- **Diagnosis using Prometheus/Grafana**:
  1. Check the **Service Health Status** gauge on the Grafana dashboard. A value of `0` indicates that the service has registered itself as unhealthy, or the scraper is failing.
  2. Query `service_health_status` in Prometheus. If target is completely down, Prometheus `up` metric will show `0` for that service target.
  3. Run `kubectl get pods -n orderflow` to see if the target service pods are `OOMKilled` or in `CrashLoopBackOff`.
- **Mitigation**:
  1. Restart the pod: `kubectl rollout restart deployment/order-service -n orderflow`.
  2. Inspect the log stream in Loki for that pod using: `{namespace="orderflow", app="order-service"}` right before the crash.

### 2. RabbitMQ Not Reachable
- **Symptom**: Services enter a `CrashLoopBackOff` on boot, or events fail to propagate. Consumer logs show `Failed to connect to RabbitMQ: amqp://rabbitmq... ConnectionRefused`.
- **Diagnosis**:
  1. Check the logs in Loki for the connection errors.
  2. Run `kubectl get pods -n orderflow -l app=rabbitmq` to check RabbitMQ broker status.
  3. Verify that the RabbitMQ service DNS resolves inside the cluster by querying `rabbitmq` on port `5672`.
- **Mitigation**:
  1. If RabbitMQ is down, check if its PVC is full: `kubectl get pvc -n orderflow`.
  2. Restart the RabbitMQ broker: `kubectl rollout restart deployment/rabbitmq -n orderflow`.
  3. Ensure that `RABBITMQ_URL` in `orderflow-config` is correctly set to `amqp://rabbitmq:5672`.

### 3. Database Connection Failure
- **Symptom**: APIs return `500 Internal Server Error` with `QueryFailedError` or `ConnectionRefused`. Logs show `Failed to connect to postgres:5432`.
- **Diagnosis**:
  1. Check the logs of the service: `{namespace="orderflow", app="auth-service"} |= "database"`.
  2. Run `kubectl get pods -n orderflow -l app=postgres` to check the Postgres StatefulSet replica status.
  3. Run `kubectl logs -n orderflow postgres-0` to inspect if database init scripts failed or if authentication was rejected.
- **Mitigation**:
  1. Confirm the credentials in `secrets.yaml` match the connection strings.
  2. Verify that the schema script mounted to postgres completed successfully: `kubectl describe statefulset postgres -n orderflow`.
  3. If Postgres PVC is locked or corrupted in Minikube/Kind, run the reset sequence in `deployment-guide.md` to reinitialize the StatefulSet.

### 4. Order Stuck in PENDING
- **Symptom**: Order is created successfully (returns status `PENDING`), but never transitions to `COMPLETED` or `FAILED`.
- **Diagnosis**:
  1. Copy the `correlationId` or `orderId` from the order response.
  2. Search for this ID in Loki: `{namespace="orderflow"} |= "<CORRELATION_ID>"`.
  3. Observe the flow of events:
     - Did `order.created` get published?
     - Did `inventory-service` receive `order.created`?
     - Did `inventory-service` publish `inventory.reserved` or `inventory.failed`?
     - Did `payment-service` receive the reservation and publish `payment.completed` or `payment.failed`?
     - Did `order-service` receive the completion event?
  4. Use the event log to pinpoint exactly which service broke the choreographed saga chain.
- **Mitigation**:
  1. If a consumer is stopped or database query is deadlocked, resolve the consumer error.
  2. Once the consumer is restarted, RabbitMQ will redeliver the unacknowledged message from the queue, resuming the saga automatically.

### 5. High Error Rate
- **Symptom**: Alerts trigger or dashboard shows a spike in the **HTTP Error Rate** panel.
- **Diagnosis**:
  1. Look at the Grafana dashboard **HTTP Error Rate (Status >= 400)** panel to see which service is generating the errors.
  2. Query Loki for that service's errors: `{namespace="orderflow", app="catalog-service"} | json | status_code >= 400`.
  3. Inspect the error logs to trace if it is validation (e.g. `BadRequestException` 400) or internal logic bugs (500).
- **Mitigation**:
  1. Fix the client request format if it is a 400 Bad Request.
  2. Roll back or patch logic bugs in code and re-deploy.

### 6. No Logs Showing in Grafana
- **Symptom**: The Loki log stream panel in Grafana shows "No logs found" or Promtail cannot send logs.
- **Diagnosis**:
  1. Check if Promtail is running: `kubectl get pods -n orderflow -l app=promtail`.
  2. Check Promtail logs for connectivity issues to Loki: `kubectl logs -n orderflow daemonset/promtail`.
  3. Verify that Promtail is authorized. Promtail requires a ServiceAccount, ClusterRole, and ClusterRoleBinding to read logs from `/var/log/pods` and query pod metadata.
- **Mitigation**:
  1. Ensure the Promtail DaemonSet has hostPath volume mounts for `/var/log` mapped correctly.
  2. Check that Loki service is up: `kubectl get svc loki -n orderflow`.
  3. Re-apply the RBAC manifests: `kubectl apply -f infra/kubernetes/monitoring/promtail.yaml`.

---

## 🐋 Environment 1: Docker Compose Troubleshooting

Common issues encountered when running the microservices locally using Docker Compose.

### 1. Database Connection Refused / Boot Failures
- **Symptom**: Service containers exit immediately with database connection errors (e.g. `ConnectionRefused` or `ENOTFOUND`).
- **Possible Causes**:
  - The PostgreSQL container (`postgres`) is still booting or initializing the logical databases while services are starting.
  - The network service hostname resolution `postgres` is not working.
- **Mitigation**:
  1. We use `depends_on: condition: service_healthy` to delay service startup. If this fails, increase the Postgres `healthcheck` retries or run:
     ```bash
     docker compose restart auth-service catalog-service inventory-service order-service payment-service notification-service
     ```
  2. Ensure the services are using the internal connection host `postgres` (not `localhost`) inside their `DATABASE_URL` configurations.

### 2. Logical Databases Not Created
- **Symptom**: Services start but crash with error `database "orderflow_auth" does not exist` (or catalog/order/etc.).
- **Possible Causes**:
  - PostgreSQL was started previously without the `schema.sql` initialization mount, creating a persistent data directory under the `orderflow_postgres_data` volume without the custom databases.
- **Mitigation**:
  - Reset the persistent volume to force PostgreSQL to re-run the initialization script inside `/docker-entrypoint-initdb.d/`:
    ```bash
    docker compose down -v
    docker compose up --build -d
    ```

### 3. Port Conflicts (3000-3006, 5432, 5672, 15672)
- **Symptom**: Docker Compose fails to start with `port is already allocated` or `bind: address already in use`.
- **Possible Causes**:
  - Local instances of Node.js processes, PostgreSQL, or RabbitMQ are running natively on the host machine and occupying the required ports.
- **Mitigation**:
  1. Stop local background services:
     - Windows: Stop PostgreSQL service via `services.msc` or stop native RabbitMQ.
     - Linux/macOS: Run `sudo systemctl stop postgresql` and `sudo rabbitmq-env stop`.
  2. Alternatively, kill processes manually or update host-mapped ports in `docker-compose.yml`.

### 4. Container Rebuilding Issues
- **Symptom**: Changes made to code are not reflected inside running containers.
- **Possible Causes**:
  - Docker Compose is reusing cached images instead of rebuilding the monorepo packages.
- **Mitigation**:
  - Force a rebuild by running:
    ```bash
    docker compose build --no-cache
    # Or restart with build flag:
    docker compose up --build -d
    ```

---

## ☸️ Environment 2: Kubernetes Troubleshooting

Common operational issues encountered when running OrderFlow Cloud on a local Kubernetes cluster.

### 1. `ImagePullBackOff` or `ErrImagePull` on App Pods
- **Symptom**: Pod status shows `ImagePullBackOff` when running `kubectl get pods -n orderflow`.
- **Possible Causes**:
  - The local Kubernetes cluster (Kind or Minikube) cannot find the specified images on your host because they have not been loaded into the cluster's internal registry.
  - The deployment specifies a remote registry instead of using the local images.
- **Mitigation**:
  1. Verify the image names match the manifests (e.g., `orderflow-order-service:latest`).
  2. Load the images manually:
     - **Kind**: `kind load docker-image orderflow-auth-service:latest --name orderflow-cluster` (repeat for each service).
     - **Minikube**: `minikube image load orderflow-auth-service:latest` (repeat for each service).
  3. Ensure `imagePullPolicy: IfNotPresent` is set in the Deployment spec. If set to `Always`, Kubernetes will try to pull from Docker Hub and fail.

### 2. Pod `CrashLoopBackOff` on Startup
- **Symptom**: Pod starts but immediately exits and enters a `CrashLoopBackOff` loop.
- **Possible Causes**:
  - Database connection fails because PostgreSQL is still booting or initializing.
  - RabbitMQ connection fails because the broker is not ready.
  - Critical environment variables (like `DATABASE_URL` or `JWT_SECRET`) are missing.
- **Mitigation**:
  1. Inspect the pod logs:
     ```bash
     kubectl logs -n orderflow <pod-name>
     ```
  2. Check if the error is `Failed to connect to RabbitMQ` or `database connection error`. Since there's no Docker-compose style `depends_on` order coordination in Kubernetes, services will restart. NestJS will retry connecting automatically, but if it exhausts retries or exits, Kubernetes will restart the pod. Allow 1-2 minutes for dependencies to become fully ready.
  3. Check that the secret and configmaps are correctly applied in the namespace:
     ```bash
     kubectl get secrets -n orderflow
     kubectl get configmaps -n orderflow
     ```

### 3. Database Connection Failure
- **Symptom**: Service logs show `ConnectionRefused` or `ENOTFOUND` targeting `postgres`.
- **Possible Causes**:
  - The database service host is incorrect. In our setup, the database hostname is defined as `postgres` (referencing the Kubernetes service named `postgres` within the `orderflow` namespace).
  - The logical databases were not initialized.
- **Mitigation**:
  1. Verify that the `postgres` pod is running and healthy:
     ```bash
     kubectl get pods -n orderflow -l app=postgres
     ```
  2. Check if the logical databases were created. Inspect Postgres pod logs during initial boot:
     ```bash
     kubectl logs -n orderflow postgres-0
     ```
     You should see output executing `init.sql` and creating the 6 databases. If Postgres was started without the ConfigMap first, delete the StatefulSet and the PVC (`kubectl delete pvc postgres-data-postgres-0 -n orderflow`) and run `deploy.ps1` again to force a clean initialization.

### 4. Ingress Routing Issues (404 Not Found / Timeout)
- **Symptom**: Accessing `http://localhost/health` or `http://localhost/api/v1/...` returns a `404` or connection timeout.
- **Possible Causes**:
  - Ingress controller is not installed or enabled in the cluster.
  - The ingress resource namespace does not match the service namespace.
- **Mitigation**:
  1. Ensure the Ingress controller is active:
     - **Minikube**: `minikube addons enable ingress`
     - **Kind**: Make sure the ingress controller YAML was applied (see Deployment Guide).
  2. Verify that the ingress resource is correctly mapped to `api-gateway` service:
     ```bash
     kubectl describe ingress api-gateway-ingress -n orderflow
     ```
  3. If you configured a host like `orderflow.local`, ensure you have mapped this domain in your hosts file to `127.0.0.1`.

---

## 🛠️ Runbook 7: Terraform Infrastructure Troubleshooting

Common issues encountered when running the Terraform automation scripts.

### 1. Docker Socket Connection Failure (Local Sandbox)
- **Symptom**: Running `terraform plan` or `apply` fails with:
  `Error: Error pinging Docker daemon: Cannot connect to the Docker daemon at unix:///var/run/docker.sock. Is the docker daemon running?` or a similar Windows named pipe error.
- **Possible Causes**:
  - The Docker Desktop application or daemon is not running on the host machine.
  - The terminal running Terraform does not have access permissions to the Docker socket.
- **Mitigation**:
  1. Open Docker Desktop and confirm it is completely booted.
  2. On Windows, ensure you are running the shell in an environment that has access to the named pipe `npipe:////./pipe/docker_engine`. Usually, restarting the terminal after starting Docker Desktop resolves this.

### 2. Host Port/Name Conflict with Docker Compose
- **Symptom**: `terraform apply` fails with:
  `Error: Unable to start container: Error response from daemon: Conflict. The container name "/orderflow-postgres-tf" is already in use by container...` or `Bind for 0.0.0.0:5432 failed: port is already allocated`.
- **Possible Causes**:
  - Docker Compose is currently running, or has left dead containers matching the database or broker.
  - Native instances of Postgres/RabbitMQ are running on the host and binding to port 5432 or 5672.
- **Mitigation**:
  1. Stop Docker Compose:
     ```bash
     cd infra/docker
     docker compose down
     ```
  2. Verify that no container named `orderflow-postgres-tf` or `orderflow-rabbitmq-tf` exists:
     ```bash
     docker ps -a
     # Remove them if stuck:
     docker rm -f orderflow-postgres-tf orderflow-rabbitmq-tf
     ```
  3. Stop native services if port 5432/5672 are occupied.

### 3. Missing AWS Credentials (Dev Environment)
- **Symptom**: Running `terraform plan` in `environments/dev` fails with:
  `Error: No valid credential sources found. Please see https://registry.terraform.io/providers/hashicorp/aws/latest/docs#authentication for more information.`
- **Possible Causes**:
  - The AWS provider cannot find active access keys or profiles.
- **Mitigation**:
  1. Configure your credentials using AWS CLI:
     ```bash
     aws configure
     ```
  2. Alternatively, temporarily export environment variables in your terminal session:
     - **Windows PowerShell**:
       ```powershell
       $env:AWS_ACCESS_KEY_ID="your_access_key"
       $env:AWS_SECRET_ACCESS_KEY="your_secret_key"
       ```
     - **Linux/macOS/Git Bash**:
       ```bash
       export AWS_ACCESS_KEY_ID="your_access_key"
       export AWS_SECRET_ACCESS_KEY="your_secret_key"
       ```

### 4. Remote State Locks
- **Symptom**: `terraform apply` or `plan` fails with:
  `Error: Error acquiring the state lock: DynamoDB Table orderflow-terraform-lock-table: ConditionalCheckFailedException: The item already exists`
- **Possible Causes**:
  - Another developer is currently applying changes, or a previous run crashed before releasing the lock.
- **Mitigation**:
  - If you are positive no other processes are running, force unlock by retrieving the Lock ID from the error message and running:
    ```bash
    terraform force-unlock <LOCK_ID>
    ```
