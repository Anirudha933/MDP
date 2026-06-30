variable "environment" {
  description = "The environment name (e.g., dev, production)"
  type        = String
  default     = "dev"
}

Variable "vpc_cidr" {
  description = "The CIDR block for the VPC"
  type        = String
  default     = "10.0.0.0/16"
}

Variable "public_subnet_cidrs" {
  description = "The CIDR blocks for the public subnets"
  type        = list(string)
  default     = ["10.0.1.0/24", "10.0.2.0/24"]
}

Variable "availability_zones" {
  description = "The availability zones to distribute subnets"
  type        = list(string)
  default     = ["us-east-1a", "us-east-1b"]
}
