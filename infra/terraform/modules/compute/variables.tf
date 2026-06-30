variable "subnet_id" {
  description = "The subnet ID to launch the EC2 instance in"
  type        = string
}

variable "security_group_id" {
  description = "The security group ID to assign to the EC2 instance"
  type        = string
}

variable "instance_type" {
  description = "The size of the EC2 instance (e.g., t2.micro for Free Tier)"
  type        = string
  default     = "t3.micro"
}

variable "environment" {
  description = "The environment name (e.g., dev, staging)"
  type        = string
  default     = "dev"
}

variable "key_name" {
  description = "The key pair name to associate with the EC2 instance"
  type        = string
  default     = "orderflow-key"
}
