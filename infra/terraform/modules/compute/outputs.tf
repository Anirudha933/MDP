output "public_ip" {
  description = "The public IP address of the EC2 VM instance"
  value       = aws_instance.app_server.public_ip
}

output "public_dns" {
  description = "The public DNS name of the EC2 VM instance"
  value       = aws_instance.app_server.public_dns
}

output "instance_id" {
  description = "The ID of the EC2 VM instance"
  value       = aws_instance.app_server.id
}
