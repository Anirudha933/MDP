variable "postgres_user" {
  description = "The PostgreSQL superuser name"
  type        = string
  default     = "postgres"
}

variable "postgres_password" {
  description = "The PostgreSQL superuser password"
  type        = string
  default     = "postgres"
}

variable "postgres_port" {
  description = "The host port to expose PostgreSQL on"
  type        = number
  default     = 5432
}

variable "rabbitmq_port" {
  description = "The host port to expose RabbitMQ AMQP on"
  type        = number
  default     = 5672
}

variable "rabbitmq_mgmt_port" {
  description = "The host port to expose RabbitMQ Management Portal on"
  type        = number
  default     = 15672
}
