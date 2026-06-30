output "postgres_container_name" {
  description = "The name of the PostgreSQL container"
  value       = docker_container.postgres.name
}

output "rabbitmq_container_name" {
  description = "The name of the RabbitMQ container"
  value       = docker_container.rabbitmq.name
}

output "postgres_endpoint" {
  description = "The connection endpoint for the PostgreSQL instance"
  value       = "postgresql://${var.postgres_user}:${var.postgres_password}@localhost:${var.postgres_port}/postgres"
}

output "rabbitmq_management_url" {
  description = "The URL to access the RabbitMQ management console"
  value       = "http://localhost:${var.rabbitmq_mgmt_port}"
}
