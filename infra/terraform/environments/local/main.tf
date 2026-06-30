# Create Docker Network for the Terraform-managed local sandbox
resource "docker_network" "orderflow_net_tf" {
  name = "orderflow-network-tf"
}

# Pull PostgreSQL Image
resource "docker_image" "postgres" {
  name         = "postgres:15-alpine"
  keep_locally = true
}

# Spin up PostgreSQL Container
resource "docker_container" "postgres" {
  name  = "orderflow-postgres-tf"
  image = docker_image.postgres.image_id

  env = [
    "POSTGRES_USER=${var.postgres_user}",
    "POSTGRES_PASSWORD=${var.postgres_password}",
    "POSTGRES_DB=postgres"
  ]

  ports {
    internal = 5432
    external = var.postgres_port
  }

  networks_advanced {
    name = docker_network.orderflow_net_tf.name
  }

  # Mount schema.sql to initialize logical databases
  volumes {
    host_path      = abspath("${path.module}/../../../schema.sql")
    container_path = "/docker-entrypoint-initdb.d/schema.sql"
  }
}

# Pull RabbitMQ Image
resource "docker_image" "rabbitmq" {
  name         = "rabbitmq:3-management-alpine"
  keep_locally = true
}

# Spin up RabbitMQ Container
resource "docker_container" "rabbitmq" {
  name  = "orderflow-rabbitmq-tf"
  image = docker_image.rabbitmq.image_id

  ports {
    internal = 5672
    external = var.rabbitmq_port
  }

  ports {
    internal = 15672
    external = var.rabbitmq_mgmt_port
  }

  networks_advanced {
    name = docker_network.orderflow_net_tf.name
  }
}
