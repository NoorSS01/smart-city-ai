#!/bin/bash

# Smart City AI Issue Reporter - Automated Deployment Script
# This script automates the deployment process for production

set -e  # Exit on error

echo "=========================================="
echo "Smart City AI Issue Reporter"
echo "Production Deployment Script"
echo "=========================================="
echo ""

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Check if AWS CLI is installed
if ! command -v aws &> /dev/null; then
    echo -e "${RED}❌ AWS CLI is not installed${NC}"
    echo "Please install AWS CLI: https://aws.amazon.com/cli/"
    exit 1
fi

# Check if SAM CLI is installed
if ! command -v sam &> /dev/null; then
    echo -e "${RED}❌ AWS SAM CLI is not installed${NC}"
    echo "Please install SAM CLI: https://aws.amazon.com/serverless/sam/"
    exit 1
fi

# Check if Node.js is installed
if ! command -v node &> /dev/null; then
    echo -e "${RED}❌ Node.js is not installed${NC}"
    echo "Please install Node.js: https://nodejs.org/"
    exit 1
fi

echo -e "${GREEN}✓ All prerequisites installed${NC}"
echo ""

# Check AWS credentials
echo "Checking AWS credentials..."
if ! aws sts get-caller-identity &> /dev/null; then
    echo -e "${RED}❌ AWS credentials not configured${NC}"
    echo "Please run: aws configure"
    exit 1
fi

ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
echo -e "${GREEN}✓ AWS credentials configured (Account: $ACCOUNT_ID)${NC}"
echo ""

# Install dependencies
echo "Installing Node.js dependencies..."
npm install
echo -e "${GREEN}✓ Dependencies installed${NC}"
echo ""

# Build SAM application
echo "Building SAM application..."
sam build
echo -e "${GREEN}✓ Build completed${NC}"
echo ""

# Deploy
echo "Deploying to AWS..."
echo -e "${YELLOW}Note: This will create resources in your AWS account${NC}"
echo ""

sam deploy \
  --stack-name smart-city-ai-reporter \
  --region us-east-1 \
  --capabilities CAPABILITY_IAM \
  --resolve-s3 \
  --no-confirm-changeset \
  --no-fail-on-empty-changeset

echo ""
echo -e "${GREEN}✓ Deployment completed successfully!${NC}"
echo ""

# Get outputs
echo "=========================================="
echo "Deployment Outputs"
echo "=========================================="
aws cloudformation describe-stacks \
  --stack-name smart-city-ai-reporter \
  --region us-east-1 \
  --query 'Stacks[0].Outputs' \
  --output table

echo ""
echo -e "${GREEN}=========================================="
echo "Next Steps"
echo "==========================================${NC}"
echo ""
echo "1. Enable Bedrock Model Access:"
echo "   - Go to AWS Console → Bedrock → Model access"
echo "   - Enable 'Anthropic - Claude 3 Haiku'"
echo ""
echo "2. Verify SES Email:"
echo "   aws ses verify-email-identity --email-address noreply@smartcity.gov --region us-east-1"
echo ""
echo "3. Configure Department Mappings:"
echo "   Use the /departments API endpoint or Admin Dashboard"
echo ""
echo "4. Update Frontend Configuration:"
echo "   Edit frontend/app.js and admin.html with your API endpoint"
echo ""
echo "5. Test the System:"
echo "   Submit a test report and verify batch email functionality"
echo ""
echo -e "${GREEN}Deployment Complete! 🚀${NC}"
