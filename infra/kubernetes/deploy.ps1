# ==============================================================================
# OrderFlow Cloud - local Kubernetes Deployment Automation Script (PowerShell)
# ==============================================================================
# Run this script to apply all Kubernetes manifests in correct order to your local cluster.
# Make sure your kubectl context is pointed to your local cluster (Kind or Minikube).
# ==============================================================================

# Ensure script-relative path resolution
$manifestsDir = $PSScriptRoot
if (-not $manifestsDir) {
    $manifestsDir = "."
}

Write-Host "=========================================" -ForegroundColor Cyan
Write-Host "🚀 Deploying OrderFlow Cloud to Kubernetes" -ForegroundColor Cyan
Write-Host "=========================================" -ForegroundColor Cyan

# 1. Namespace Creation
Write-Host "`n[1/5] Creating Namespace..." -ForegroundColor Yellow
kubectl apply -f "$manifestsDir/namespace.yaml"

# 2. ConfigMaps and Secrets
Write-Host "`n[2/5] Creating Configurations and Secrets..." -ForegroundColor Yellow
kubectl apply -f "$manifestsDir/configmaps.yaml"

# Copy secrets.example.yaml to secrets.yaml if it doesn't exist
$secretsFile = "$manifestsDir/secrets.yaml"
$secretsExampleFile = "$manifestsDir/secrets.example.yaml"

if (-not (Test-Path $secretsFile)) {
    Write-Host "ℹ️ 'secrets.yaml' not found. Copying from 'secrets.example.yaml' as development template..." -ForegroundColor Gray
    Copy-Item $secretsExampleFile $secretsFile
}

kubectl apply -f $secretsFile

# 3. Infrastructure (PostgreSQL and RabbitMQ)
Write-Host "`n[3/5] Deploying Infrastructure Services (PostgreSQL & RabbitMQ)..." -ForegroundColor Yellow
kubectl apply -f "$manifestsDir/postgres.yaml"
kubectl apply -f "$manifestsDir/rabbitmq.yaml"

Write-Host "⌛ Waiting 10 seconds for databases and broker services to initialize..." -ForegroundColor Gray
Start-Sleep -Seconds 10

# 4. Application Microservices
Write-Host "`n[4/5] Deploying Microservices..." -ForegroundColor Yellow
$appsDir = "$manifestsDir/apps"
$services = Get-ChildItem -Path $appsDir -Filter *.yaml

foreach ($service in $services) {
    Write-Host "Applying manifest for $($service.BaseName)..." -ForegroundColor Gray
    kubectl apply -f $service.FullName
}

# 5. Ingress Controller Configuration
Write-Host "`n[5/5] Deploying NGINX Ingress..." -ForegroundColor Yellow
kubectl apply -f "$manifestsDir/ingress.yaml"

Write-Host "`n=========================================" -ForegroundColor Green
Write-Host "🎉 Deployment Manifests Applied Successfully!" -ForegroundColor Green
Write-Host "=========================================" -ForegroundColor Green
Write-Host "`nTo check the status of your deployments, run:"
Write-Host "  kubectl get all -n orderflow" -ForegroundColor Cyan
Write-Host "`nTo follow logs of a specific service, run:"
Write-Host "  kubectl logs -n orderflow -l app=order-service --tail=50 -f" -ForegroundColor Cyan
Write-Host "`nTo test services locally via port-forwarding:"
Write-Host "  kubectl port-forward svc/api-gateway 3000:3000 -n orderflow" -ForegroundColor Cyan
Write-Host "=========================================" -ForegroundColor Green
