resource "aws_vpc" "main" {
  cidr_block           = var.vpc_cidr
  enable_dns_hostnames = true
  enable_dns_support   = true

  tags = {
    Name        = "orderflow-${var.environment}-vpc"
    Environment = var.environment
  }
}

resource "aws_internet_gateway" "gw" {
  vpc_id = aws_vpc.main.id

  tags = {
    Name        = "orderflow-${var.environment}-igw"
    Environment = var.environment
  }
}

resource "aws_subnet" "public" {
  count                   = length(var.public_subnet_cidrs)
  vpc_id                  = aws_vpc.main.id
  cidr_block              = var.public_subnet_cidrs[count.index]
  availability_zone       = var.availability_zones[count.index]
  map_public_ip_on_launch = true

  tags = {
    Name        = "orderflow-${var.environment}-public-subnet-${count.index + 1}"
    Environment = var.environment
  }
}

resource "aws_route_table" "public" {
  vpc_id = aws_vpc.main.id

  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.gw.id
  }

  tags = {
    Name        = "orderflow-${var.environment}-public-rt"
    Environment = var.environment
  }
}

resource "aws_route_table_association" "public" {
  count          = length(var.public_subnet_cidrs)
  subnet_id      = aws_subnet.public[count.index].id
  route_table_id = aws_route_table.public.id
}

# ==============================================================================
# OPTIONAL PRODUCTION-STYLE PRIVATE SUBNETS & NAT GATEWAYS (DISABLED BY DEFAULT)
# ==============================================================================
# The resources below demonstrate a production structure where workloads run in 
# private subnets and communicate through NAT Gateways. They are commented out by 
# default because NAT Gateways incur a flat hourly rate on AWS (approx $32+/month).
#
# variable "private_subnet_cidrs" {
#   default = ["10.0.10.0/24", "10.0.11.0/24"]
# }
#
# resource "aws_subnet" "private" {
#   count             = length(var.private_subnet_cidrs)
#   vpc_id            = aws_vpc.main.id
#   cidr_block        = var.private_subnet_cidrs[count.index]
#   availability_zone = var.availability_zones[count.index]
#   tags = {
#     Name = "orderflow-${var.environment}-private-${count.index}"
#   }
# }
#
# resource "aws_eip" "nat" {
#   count      = 1
#   domain     = "vpc"
# }
#
# resource "aws_nat_gateway" "nat" {
#   count         = 1
#   allocation_id = aws_eip.nat[0].id
#   subnet_id     = aws_subnet.public[0].id # Place NAT GW in public subnet
#   tags = {
#     Name = "orderflow-${var.environment}-nat"
#   }
# }
#
# resource "aws_route_table" "private" {
#   vpc_id = aws_vpc.main.id
#   route {
#     cidr_block     = "0.0.0.0/0"
#     nat_gateway_id = aws_nat_gateway.nat[0].id
#   }
# }
#
# resource "aws_route_table_association" "private" {
#   count          = length(var.private_subnet_cidrs)
#   subnet_id      = aws_subnet.private[count.index].id
#   route_table_id = aws_route_table.private.id
# }
