resource "aws_security_group" "vm_sg" {
  name        = "orderflow-${var.environment}-vm-sg"
  description = "Security group for OrderFlow VM instance"
  vpc_id      = var.vpc_id

  # SSH Access
  ingress {
    description = "Allow SSH from authorized CIDRs"
    from_port   = 22
    to_port     = 22
    protocol    = "tcp"
    cidr_blocks = var.allowed_ssh_cidr
  }

  # HTTP Web Ingress
  ingress {
    description = "Allow standard HTTP traffic"
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  # HTTPS Web Ingress
  ingress {
    description = "Allow standard HTTPS traffic"
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  # API Gateway Ingress (Direct endpoint query check)
  ingress {
    description = "Allow external requests to API Gateway"
    from_port   = 3000
    to_port     = 3000
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  # Observability Dashboards Ingress (Grafana)
  ingress {
    description = "Allow Grafana access for monitoring demonstration"
    from_port   = 31000 # maps to standard K8s NodePort for Grafana if run under NodePort service
    to_port     = 31000
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  # Outbound Rule
  egress {
    description = "Allow all outbound traffic"
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name        = "orderflow-${var.environment}-vm-sg"
    Environment = var.environment
  }
}
