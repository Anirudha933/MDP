output "vpc_id" {
  description = "The ID of the provisioned VPC"
  value       = module.network.vpc_id
}

output "public_subnet_ids" {
  description = "List of IDs of the provisioned public subnets"
  value       = module.network.public_subnet_ids
}

output "vm_public_ip" {
  description = "The public IP address of the provisioned EC2 instance"
  value       = module.compute.public_ip
}

output "vm_public_dns" {
  description = "The public DNS name of the provisioned EC2 instance"
  value       = module.compute.public_dns
}

output "vm_instance_id" {
  description = "The ID of the provisioned EC2 instance"
  value       = module.compute.instance_id
}
