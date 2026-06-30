# OrderFlow Cloud - Infrastructure as Code (IaC) with Terraform

This directory houses the **Terraform** configurations for provisioning and managing the infrastructure required by the OrderFlow Cloud microservices. 

It introduces a modular design separating resources into networks, security rules, and compute VMs, with separate target environments for local development and AWS staging.

---

## ⚠️ CRITICAL COST SAFETY WARNINGS

Running infrastructure on public clouds (like AWS) can quickly accrue actual costs. Please read and strictly adhere to the following safety protocols:

*   **Cost Responsibility**: Provisioning resources in the `dev` directory (such as EC2 instances) can cost money.
*   **Default Exclusions**: High-cost items like **Amazon EKS (Elastic Kubernetes Service)** and **NAT Gateways** have been omitted or deactivated in the active deployment configuration. EKS is documented as a future-upgrade-only reference under `modules/eks/`.
*   **Run Plan First**: Always execute `terraform plan` to verify the list of resources to be created before applying.
*   **Tear Down Immediately**: After testing your cloud deployment, immediately tear down all resources by running:
    ```bash
    terraform destroy
    ```
*   **Never Commit Secrets**: Do not commit actual `terraform.tfvars` files containing cloud credentials or access keys to the repository. Standard examples (`.example`) are provided instead.

---

## 📂 Directory Structure

This project uses a clean modular structure. Below is the ASCII directory layout:

```text
infra/terraform/
  README.md
  environments/
    local/
      providers.tf
      main.tf
      variables.tf
      outputs.tf
      terraform.tfvars.example
    dev/
      providers.tf
      main.tf
      variables.tf
      outputs.tf
      terraform.tfvars.example
  modules/
    network/
      main.tf
      variables.tf
      outputs.tf
    compute/
      main.tf
      variables.tf
      outputs.tf
    security/
      main.tf
      variables.tf
      outputs.tf
  modules/eks/
    README.md
```

### Component Details
*   **`modules/network`**: Manages VPC, public subnets, and internet routing.
*   **`modules/security`**: Configures Security Groups and inbound port rules (SSH: 22, HTTP: 80, HTTPS: 443, Gateway: 3000).
*   **`modules/compute`**: Provisions a single small EC2 instance running Ubuntu and executes a bootstrap script to pre-install Docker, Docker Compose, and a lightweight Kubernetes control plane (k3s).
*   **`modules/eks`**: Contains architectural documentation and HCL code blocks for future migration to AWS EKS.
*   **`environments/local`**: A cost-free playground using the Docker provider to locally spin up Postgres and RabbitMQ.
*   **`environments/dev`**: Provisions AWS VM infrastructure using the custom modules.

---

## 🛠️ Environments

### 🐳 1. Local Environment (`environments/local`)

This environment uses the **Docker Provider** to spin up database and message broker containers on a dedicated Docker network.

> [!NOTE]
> **Important Distinction:** This local environment is intended as an **IaC learning and verification sandbox**. For running and working on the microservices application, **Docker Compose** (`infra/docker/docker-compose.yml`) remains the primary local orchestration tool. Use this local Terraform sandbox to test and learn IaC mechanics safely without cloud costs.

#### Prerequisites
*   Docker Desktop or Daemon running on the host system.
*   Terraform CLI installed.

#### Quick Start
1.  Navigate to the local environment folder:
    ```bash
    cd infra/terraform/environments/local
    ```
2.  Initialize the Docker provider:
    ```bash
    terraform init
    ```
3.  Perform a dry run to verify the plan:
    ```bash
    terraform plan
    ```
4.  Apply the configuration to launch the PostgreSQL and RabbitMQ containers:
    ```bash
    terraform apply -auto-approve
    ```
5.  Check your Docker containers; you will see `orderflow-postgres-tf` and `orderflow-rabbitmq-tf` running on the network `orderflow-network-tf`. Note that `schema.sql` was automatically loaded to provision logical databases.
6.  Tear down the containers:
    ```bash
    terraform destroy -auto-approve
    ```

---

### ☁️ 2. AWS Dev Environment (`environments/dev`)

This environment connects to your AWS account to deploy a custom VPC, security rules, and a single EC2 instance pre-booted with Docker and k3s.

#### Prerequisites
*   AWS CLI installed and configured (`aws configure`) or environment credentials (`AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`) exported.
*   An existing AWS EC2 Key Pair created on your AWS Console (set this in variables).

#### Quick Start
1.  Navigate to the dev folder:
    ```bash
    cd infra/terraform/environments/dev
    ```
2.  Initialize the AWS provider:
    ```bash
    terraform init
    ```
3.  Copy and customize input variables:
    ```bash
    cp terraform.tfvars.example terraform.tfvars
    ```
    Edit `terraform.tfvars` to set your specific `aws_region` and `key_name`.
4.  Preview the cloud resources:
    ```bash
    terraform plan
    ```
5.  Provision the resources (Note: This will trigger actual AWS charges):
    ```bash
    terraform apply
    ```
6.  To connect to the newly created VM, check the output variable `vm_public_ip` and SSH into it:
    ```bash
    ssh -i /path/to/your/key.pem ubuntu@<vm_public_ip>
    ```
7.  **Tear down resources immediately after testing**:
    ```bash
    terraform destroy
    ```

---

## 🏛️ Terraform Core Concepts Utilized

### 📦 1. Providers
Providers are plugins that translate Terraform's declarative language into API requests to cloud vendors.
*   **Docker Provider** (`kreuzwerker/docker`): Leveraged in `local` to interact directly with the local Docker daemon.
*   **AWS Provider** (`hashicorp/aws`): Leveraged in `dev` to communicate with the AWS Management APIs.

### 📝 2. Variables & Inputs
Input variables allow parameterizing Terraform modules so they remain reusable and decoupled.
*   Defined in `variables.tf` and passed down inside environment blocks.
*   Default parameters are set in variables, but can be overridden at runtime using a `.tfvars` file or environment variables prefixed with `TF_VAR_`.

### 💾 3. State Management
State tracking is the core of how Terraform determines which resources to update, delete, or create.
*   **Local State**: Saved by default as `terraform.tfstate` inside the environment folder. This state represents the single source of truth for your infrastructure.
*   **Remote State (Production Practice)**: For team environments, state is stored remotely (e.g., in an AWS S3 bucket) with state locking handled via DynamoDB. A commented-out backend template is provided in `environments/dev/providers.tf` to show this setup.

### 📤 4. Outputs
Outputs expose information about resources to the terminal and other scripts.
*   Defined in `outputs.tf` (e.g., exposing `vm_public_ip` to know where to SSH or connect).

---

## 🚀 Future Integrations: IaC in CI/CD

In standard enterprise environments, Terraform is run automatically through CI/CD pipelines (e.g., GitHub Actions) instead of a developer's machine:
1.  **Pull Request Pipeline**: Runs `terraform fmt -check`, `terraform validate`, and `terraform plan`. The generated plan is posted as a PR comment for senior developers to review.
2.  **Merge-to-Main Pipeline**: Runs `terraform apply` using credentials stored in GitHub Secrets, updating the environment automatically.
