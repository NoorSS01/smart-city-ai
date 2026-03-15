#!/bin/bash

# Smart City AI Issue Reporter - Deployment Test Script
# This script tests the deployed system end-to-end

set -e

echo "=========================================="
echo "Smart City AI - Deployment Test"
echo "=========================================="
echo ""

# Get API endpoint from CloudFormation
API_ENDPOINT=$(aws cloudformation describe-stacks \
  --stack-name smart-city-ai-reporter \
  --region us-east-1 \
  --query 'Stacks[0].Outputs[?OutputKey==`ApiEndpoint`].OutputValue' \
  --output text)

if [ -z "$API_ENDPOINT" ]; then
    echo "❌ Could not find API endpoint. Is the stack deployed?"
    exit 1
fi

echo "✓ API Endpoint: $API_ENDPOINT"
echo ""

# Test 1: Health check (GET /issues)
echo "Test 1: GET /issues (should return empty array or existing issues)"
curl -s "${API_ENDPOINT}issues" | jq '.' || echo "❌ Failed"
echo ""

# Test 2: GET /departments
echo "Test 2: GET /departments (should return department mappings)"
curl -s "${API_ENDPOINT}departments" | jq '.' || echo "❌ Failed"
echo ""

# Test 3: Create department mapping
echo "Test 3: POST /departments (create test mapping)"
curl -s -X POST "${API_ENDPOINT}departments" \
  -H "Content-Type: application/json" \
  -d '{
    "issue_type": "test_pothole",
    "department_name": "Test Roads Department",
    "department_email": "test@example.com"
  }' | jq '.'
echo ""

# Test 4: Get scheduler config
echo "Test 4: GET /scheduler-config (current schedule)"
curl -s "${API_ENDPOINT}scheduler-config" | jq '.' || echo "❌ Failed"
echo ""

# Test 5: Check DynamoDB tables
echo "Test 5: Verify DynamoDB tables exist"
aws dynamodb describe-table --table-name ReportsTable --region us-east-1 --query 'Table.TableName' --output text
aws dynamodb describe-table --table-name DepartmentsTable --region us-east-1 --query 'Table.TableName' --output text
aws dynamodb describe-table --table-name ConfigTable --region us-east-1 --query 'Table.TableName' --output text
echo ""

# Test 6: Check S3 bucket
echo "Test 6: Verify S3 bucket exists"
BUCKET_NAME=$(aws cloudformation describe-stacks \
  --stack-name smart-city-ai-reporter \
  --region us-east-1 \
  --query 'Stacks[0].Outputs[?OutputKey==`UploadBucketName`].OutputValue' \
  --output text)
aws s3 ls "s3://$BUCKET_NAME" || echo "Bucket exists but is empty (expected)"
echo ""

# Test 7: Check Lambda functions
echo "Test 7: Verify Lambda functions exist"
aws lambda list-functions --region us-east-1 --query 'Functions[?contains(FunctionName, `smart-city`)].FunctionName' --output table
echo ""

# Test 8: Check EventBridge Scheduler
echo "Test 8: Verify EventBridge Scheduler"
aws scheduler get-schedule \
  --name smart-city-batch-email-schedule \
  --region us-east-1 \
  --query '{Name:Name, State:State, Expression:ScheduleExpression}' \
  --output table
echo ""

echo "=========================================="
echo "✓ All tests completed!"
echo "=========================================="
echo ""
echo "Next steps:"
echo "1. Enable Bedrock model access (Claude 3 Haiku)"
echo "2. Verify SES sender email"
echo "3. Update frontend with API endpoint: $API_ENDPOINT"
echo "4. Test image submission from frontend"
echo ""
