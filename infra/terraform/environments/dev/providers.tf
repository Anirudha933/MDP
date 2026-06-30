terraform {
  required_version = ">= 1.0.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }

  # ==============================================================================
  # OPTIONAL PRODUCTION-STYLE REMOTE STATE STORAGE & LOCKING (DISABLED BY DEFAULT)
  # ==============================================================================
  # Standard practice stores state files in a secure S3 bucket with state locking 
  # via DynamoDB to prevent concurrent writes.
  #
  # backend "s3" {
  #   bucket         = "orderflow-terraform-state-bucket"
  #   key            = "dev/terraform.tfstate"
  #   region         = "us-east-1"
  #   dynamodb_table = "orderflow-terraform-lock-table"
  #   encrypt        = true
  # }
}

provider "aws" {
  region = var.aws_region
}
