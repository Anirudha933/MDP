# AWS Elastic Kubernetes Service (EKS) Module (Future Upgrade)

This module represents a production-grade infrastructure path for running **OrderFlow Cloud** on managed Kubernetes. It is documented here as an optional future upgrade and is **not** wired into the active dev environment to prevent unnecessary cloud costs.

---

## Technical Overview

A production deployment on AWS EKS typically includes:
1.  **EKS Control Plane**: Managed Kubernetes master nodes distributed across multiple Availability Zones.
2.  **Managed Node Groups**: EC2 worker nodes running the Kubernetes kubelet daemon, configured with auto-scaling groups.
3.  **IAM Roles for Service Accounts (IRSA)**: Integrates AWS IAM roles with Kubernetes service accounts for secure access control to AWS services (e.g., RDS, SQS, S3).
4.  **AWS Load Balancer Controller**: Deploys Application Load Balancers (ALBs) or Network Load Balancers (NLBs) dynamically when Kubernetes Ingress or Service resources are created.

---

## Future Implementation Details (Terraform HCL Example)

Should you decide to implement EKS in the future, you can provision it using the following structures:

### 1. Variables Definition (`variables.tf`)

```hcl
variable "vpc_id" {
  description = "The VPC ID where EKS will be launched"
  type        = string
}

variable "subnet_ids" {
  description = "A list of subnet IDs to launch EKS worker nodes in"
  type        = list(string)
}

variable "cluster_name" {
  description = "Name of the EKS cluster"
  type        = string
  default     = "orderflow-cluster"
}

variable "environment" {
  description = "Deployment environment"
  type        = string
  default     = "production"
}
```

### 2. EKS Cluster Provisioning (`main.tf`)

```hcl
# IAM Role for EKS Control Plane
resource "aws_iam_role" "cluster" {
  name = "${var.cluster_name}-role"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Action = "sts:AssumeRole"
        Effect = "Allow"
        Principal = {
          Service = "eks.amazonaws.com"
        }
      }
    ]
  })
}

resource "aws_iam_role_policy_attachment" "cluster_policy" {
  policy_arn = "arn:aws:iam::aws:policy/AmazonEKSClusterPolicy"
  role       = aws_iam_role.cluster.name
}

# Provision Cluster Control Plane
resource "aws_eks_cluster" "eks" {
  name     = var.cluster_name
  role_arn = aws_iam_role.cluster.arn

  vpc_config {
    subnet_ids             = var.subnet_ids
    endpoint_private_access = true
    endpoint_public_access  = true
  }

  depends_on = [
    aws_iam_role_policy_attachment.cluster_policy
  ]
}

# IAM Role for EKS Worker Nodes
resource "aws_iam_role" "node_group" {
  name = "${var.cluster_name}-node-group-role"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Action = "sts:AssumeRole"
        Effect = "Allow"
        Principal = {
          Service = "ec2.amazonaws.com"
        }
      }
    ]
  })
}

resource "aws_iam_role_policy_attachment" "worker_node_policy" {
  policy_arn = "arn:aws:iam::aws:policy/AmazonEKSWorkerNodePolicy"
  role       = aws_iam_role.node_group.name
}

resource "aws_iam_role_policy_attachment" "cni_policy" {
  policy_arn = "arn:aws:iam::aws:policy/AmazonEKS_CNI_Policy"
  role       = aws_iam_role.node_group.name
}

resource "aws_iam_role_policy_attachment" "registry_policy" {
  policy_arn = "arn:aws:iam::aws:policy/AmazonEC2ContainerRegistryReadOnly"
  role       = aws_iam_role.node_group.name
}

# Provision Managed Worker Nodes
resource "aws_eks_node_group" "nodes" {
  cluster_name    = aws_eks_cluster.eks.name
  node_group_name = "orderflow-node-group"
  node_role_arn   = aws_iam_role.node_group.arn
  subnet_ids      = var.subnet_ids

  scaling_config {
    desired_size = 2
    max_size     = 5
    min_size     = 1
  }

  instance_types = ["t3.medium"]

  depends_on = [
    aws_iam_role_policy_attachment.worker_node_policy,
    aws_iam_role_policy_attachment.cni_policy,
    aws_iam_role_policy_attachment.registry_policy
  ]
}
```

### 3. Exposing Cluster Endpoints (`outputs.tf`)

```hcl
output "cluster_endpoint" {
  value = aws_eks_cluster.eks.endpoint
}

output "cluster_certificate_authority_data" {
  value = aws_eks_cluster.eks.certificate_authority[0].data
}

output "cluster_security_group_id" {
  value = aws_eks_cluster.eks.vpc_config[0].cluster_security_group_id
}
```
