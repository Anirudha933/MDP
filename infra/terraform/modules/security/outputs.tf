output "vm_security_group_id" {
  description = "The ID of the security group for the VM"
  value       = aws_security_group.vm_sg.id
}
