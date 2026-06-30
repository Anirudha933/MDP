variable "vpc_id" {
  description = "The VPC ID where security groups will be created"
  type        = string
}

variable "environment" {
  description = "The environment name (e.g., dev, local)"
  type        = string
  default     = "dev"
}

variable "allowed_ssh_cidr" {
  description = "CIDR block permitted to access SSH port 22"
  type        = list(string)
  default     = ["0.0.0.0/0"]
}
