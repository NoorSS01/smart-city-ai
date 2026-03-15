# Smart City AI Issue Reporter - Automated Deployment Script (PowerShell)
# This script automates the deployment process for production on Windows

$ErrorActionPreference = "Stop"

Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "Smart City AI Issue Reporter" -ForegroundColor Cyan
Write-Host "Production Deployment Script" -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host ""

# Check if AWS CLI is installed
try {
    $null = aws --version
    Write-Host "✓ AWS CLI is installed" -ForegroundColor Green
} catch {
    Write-Host "❌ AWS CLI is not installed" -ForegroundColor Red
    Write-Host "Please install AWS CLI: https://aws.amazon.com/cli/" -ForegroundColor Yellow
    exit 1
}

# Check if SAM CLI is installed
try {
    $null = sam --version
    Write-Host "✓ AWS SAM CLI is installed" -ForegroundColor Green
} catch {
    Write-Host "❌ AWS SAM CLI is not installed" -ForegroundColor Red
    Write-Host "Please install SAM CLI: https://aws.amazon.com/serverless/sam/" -ForegroundColor Yellow
    exit 1
}

# Check if Node.js is installed
try {
    $null = node --version
    Write-Host "✓ Node.js is installed" -ForegroundColor Green
} catch {
    Write-Host "❌ Node.js is not installed" -ForegroundColor Red
    Write-Host "Please install Node.js: https://nodejs.org/" -ForegroundColor Yellow
    exit 1
}

Write-Host ""

# Check AWS credentials
Write-Host "Checking AWS credentials..." -ForegroundColor Yellow
try {
    $accountId = aws sts get-caller-identity --query Account --output text
    Write-Host "✓ AWS credentials configured (Account: $accountId)" -ForegroundColor Green
} catch {
    Write-Host "❌ AWS credentials not configured" -ForegroundColor Red
    Write-Host "Please run: aws configure" -ForegroundColor Yellow
    exit 1
}

Write-Host ""

# Install dependencies
Write-Host "Installing Node.js dependencies..." -ForegroundColor Yellow
npm install
Write-Host "✓ Dependencies installed" -ForegroundColor Green
Write-Host ""

# Build SAM application
Write-Host "Building SAM application..." -ForegroundColor Yellow
sam build
Write-Host "✓ Build completed" -ForegroundColor Green
Write-Host ""

# Deploy
Write-Host "Deploying to AWS..." -ForegroundColor Yellow
Write-Host "Note: This will create resources in your AWS account" -ForegroundColor Cyan
Write-Host ""

sam deploy `
  --stack-name smart-city-ai-reporter `
  --region us-east-1 `
  --capabilities CAPABILITY_IAM `
  --resolve-s3 `
  --no-confirm-changeset `
  --no-fail-on-empty-changeset

Write-Host ""
Write-Host "✓ Deployment completed successfully!" -ForegroundColor Green
Write-Host ""

# Get outputs
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "Deployment Outputs" -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan
aws cloudformation describe-stacks `
  --stack-name smart-city-ai-reporter `
  --region us-east-1 `
  --query 'Stacks[0].Outputs' `
  --output table

Write-Host ""
Write-Host "==========================================" -ForegroundColor Green
Write-Host "Next Steps" -ForegroundColor Green
Write-Host "==========================================" -ForegroundColor Green
Write-Host ""
Write-Host "1. Enable Bedrock Model Access:" -ForegroundColor Yellow
Write-Host "   - Go to AWS Console → Bedrock → Model access"
Write-Host "   - Enable 'Anthropic - Claude 3 Haiku'"
Write-Host ""
Write-Host "2. Verify SES Email:" -ForegroundColor Yellow
Write-Host "   aws ses verify-email-identity --email-address noreply@smartcity.gov --region us-east-1"
Write-Host ""
Write-Host "3. Configure Department Mappings:" -ForegroundColor Yellow
Write-Host "   Use the /departments API endpoint or Admin Dashboard"
Write-Host ""
Write-Host "4. Update Frontend Configuration:" -ForegroundColor Yellow
Write-Host "   Edit frontend/app.js and admin.html with your API endpoint"
Write-Host ""
Write-Host "5. Test the System:" -ForegroundColor Yellow
Write-Host "   Submit a test report and verify batch email functionality"
Write-Host ""
Write-Host "Deployment Complete! 🚀" -ForegroundColor Green
