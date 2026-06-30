module "network" {
  source = "../../modules/network"

  environment         = var.environment
  vpc_cidr            = var.vpc_cidr
  public_subnet_cidrs = var.public_subnet_cidrs
  availability_zones  = var.availability_zones
}

module "security" {
  source = "../../modules/security"

  vpc_id           = module.network.vpc_id
  environment      = var.environment
  allowed_ssh_cidr = var.allowed_ssh_cidr
}

module "compute" {
  source = "../../modules/compute"

  environment       = var.environment
  subnet_id         = module.network.public_subnet_ids[0]
  security_group_id = module.security.vm_security_group_id
  instance_type     = var.instance_type
  key_name          = var.key_name
}
