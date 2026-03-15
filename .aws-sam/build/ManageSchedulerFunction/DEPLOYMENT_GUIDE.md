# Smart City AI Issue Reporter - Production Deployment Guide

## Overview
This guide will help you deploy the enhanced Smart City AI Issue Reporter system with:
- ✅ Two-stage report status (PENDING_EMAIL → REPORTED)
- ✅ Scheduled batch emails per department (weekly/bi-weekly, admin-configurable)
- ✅ Claude 3 Haiku AI classification with one-line summaries
- ✅ EventBridge Scheduler for flexible cron jobs
- ✅ Production-grade infrastructure

---

## Prerequisites

### 1. Install AWS CLI
```bash
# Windows (PowerShell as Administrator)
msiexec.exe /i https://awscli.amazonaws.com/AWSCLIV2.msi

# Verify installation
aws --version
```

### 2. Install AWS SAM CLI
```bash
# Windows (PowerShell as Administrator)
# Download from: https://github.com/aws/aws-sam-cli/releases/latest/download/AWS_SAM_CLI_64_PY3.msi
# Or use Chocolatey:
choco install aws-sam-cli

# Verify installation
sam --version
```

### 3. Install Node.js (if not already installed)
```bash
# Download from: https://nodejs.org/
# Verify installation
node --version
npm --version
```

---

## Step 1: Configure AWS CLI with Programmatic Access

### Create Access Keys
1. Log into AWS Console: https://630596767095.signin.aws.amazon.com/console
2. Username: `noor-admin`
3. Password: `Noor@123`
4. Navigate to: **IAM → Users → noor-admin → Security credentials**
5. Click **"Create access key"**
6. Choose **"Command Line Interface (CLI)"**
7. Click **"Create access key"**
8. **IMPORTANT**: Copy both:
   - Access Key ID
   - Secret Access Key

### Configure AWS CLI
```bash
aws configure
```

Enter the following when prompted:
```
AWS Access Key ID: [paste your Access Key ID]
AWS Secret Access Key: [paste your Secret Access Key]
Default region name: us-east-1
Default output format: json
```

### Verify Configuration
```bash
aws sts get-caller-identity
```

You should see output with your account ID (630596767095).

---

## Step 2: Enable Amazon Bedrock Model Access

### Enable Claude 3 Haiku
```bash
# This must be done via AWS Console (one-time setup)
```

1. Go to AWS Console → **Amazon Bedrock**
2. Click **"Model access"** in left sidebar
3. Click **"Manage model access"**
4. Find **"Anthropic - Claude 3 Haiku"**
5. Check the box next to it
6. Click **"Request model access"**
7. Wait for approval (usually instant for Haiku)

---

## Step 3: Verify and Configure Amazon SES

### Verify Sender Email Address
```bash
# Replace with your actual email address
aws ses verify-email-identity --email-address noreply@smartcity.gov --region us-east-1
```

**IMPORTANT**: Check your email inbox and click the verification link!

### For Testing (SES Sandbox Mode)
If you're in SES Sandbox, also verify recipient emails:
```bash
# Verify department emails that will receive reports
aws ses verify-email-identity --email-address roads@city.gov --region us-east-1
aws ses verify-email-identity --email-address sanitation@city.gov --region us-east-1
```

### Request Production Access (Optional)
To send to any email without verification:
1. Go to AWS Console → **Amazon SES**
2. Click **"Account dashboard"**
3. Click **"Request production access"**
4. Fill out the form and submit

---

## Step 4: Install Dependencies

```bash
npm install
```

---

## Step 5: Build and Deploy with SAM

### Build the Application
```bash
sam build
```

### Deploy to AWS
```bash
sam deploy --guided
```

When prompted, enter:
```
Stack Name: smart-city-ai-reporter
AWS Region: us-east-1
Confirm changes before deploy: Y
Allow SAM CLI IAM role creation: Y
Disable rollback: N
Save arguments to configuration file: Y
SAM configuration file: samconfig.toml
SAM configuration environment: default
```

**Wait for deployment to complete** (5-10 minutes).

---

## Step 6: Get Your API Endpoint

After deployment completes, you'll see outputs:
```
Outputs:
  ApiEndpoint: https://xxxxxxxxxx.execute-api.us-east-1.amazonaws.com/Prod/
  UploadBucketName: smart-city-reports-630596767095-us-east-1
  ...
```

**Copy the ApiEndpoint URL** - you'll need it for the frontend.

---

## Step 7: Configure Frontend

### Update frontend/app.js
Find the line:
```javascript
const CONFIG = {
    API_BASE_URL: 'YOUR_API_ENDPOINT_HERE'
};
```

Replace with your actual API endpoint (remove trailing slash):
```javascript
const CONFIG = {
    API_BASE_URL: 'https://xxxxxxxxxx.execute-api.us-east-1.amazonaws.com/Prod'
};
```

### Update admin.html
Find the line:
```javascript
const CONFIG = {
    API_BASE_URL: 'https://xm4ged9kuk.execute-api.us-east-1.amazonaws.com/Prod'
};
```

Replace with your actual API endpoint.

---

## Step 8: Set Up Department Mappings

### Create Department Mappings via API
```bash
# Example: Map "pothole" to Roads Department
curl -X POST https://YOUR_API_ENDPOINT/Prod/departments \
  -H "Content-Type: application/json" \
  -d '{
    "issue_type": "pothole",
    "department_name": "Roads Department",
    "department_email": "roads@city.gov"
  }'

# Example: Map "garbage_accumulation" to Sanitation
curl -X POST https://YOUR_API_ENDPOINT/Prod/departments \
  -H "Content-Type: application/json" \
  -d '{
    "issue_type": "garbage_accumulation",
    "department_name": "Sanitation Department",
    "department_email": "sanitation@city.gov"
  }'
```

Or use the Admin Dashboard UI after hosting the frontend.

---

## Step 9: Configure Batch Email Schedule

### Default Schedule
By default, batch emails are sent **every Monday at 9:00 AM UTC**.

### Change Schedule via API
```bash
# Weekly schedule - Every Friday at 2:00 PM UTC
curl -X POST https://YOUR_API_ENDPOINT/Prod/scheduler-config \
  -H "Content-Type: application/json" \
  -d '{
    "frequency": "weekly",
    "day_of_week": "friday",
    "time": "14:00",
    "timezone": "UTC"
  }'

# Bi-weekly schedule (every 14 days)
curl -X POST https://YOUR_API_ENDPOINT/Prod/scheduler-config \
  -H "Content-Type: application/json" \
  -d '{
    "frequency": "biweekly",
    "time": "09:00",
    "timezone": "America/New_York"
  }'
```

### Get Current Schedule
```bash
curl https://YOUR_API_ENDPOINT/Prod/scheduler-config
```

---

## Step 10: Host the Frontend

### Option A: S3 Static Website Hosting
```bash
# Create S3 bucket for frontend
aws s3 mb s3://smart-city-frontend-630596767095 --region us-east-1

# Enable static website hosting
aws s3 website s3://smart-city-frontend-630596767095 \
  --index-document index.html \
  --error-document index.html

# Upload frontend files
aws s3 sync . s3://smart-city-frontend-630596767095 \
  --exclude ".git/*" \
  --exclude "src/*" \
  --exclude "node_modules/*" \
  --exclude ".kiro/*"

# Make bucket public (for testing)
aws s3api put-bucket-policy --bucket smart-city-frontend-630596767095 \
  --policy '{
    "Version": "2012-10-17",
    "Statement": [{
      "Sid": "PublicReadGetObject",
      "Effect": "Allow",
      "Principal": "*",
      "Action": "s3:GetObject",
      "Resource": "arn:aws:s3:::smart-city-frontend-630596767095/*"
    }]
  }'
```

Access your app at:
```
http://smart-city-frontend-630596767095.s3-website-us-east-1.amazonaws.com
```

### Option B: Local Testing
```bash
# Install a simple HTTP server
npm install -g http-server

# Run from project root
http-server -p 8080

# Access at: http://localhost:8080
```

---

## Step 11: Test the System

### Test 1: Submit a Report
1. Open the frontend in your browser
2. Allow camera and location permissions
3. Capture an image of an infrastructure issue
4. Submit the report
5. Check that status is **PENDING_EMAIL**

### Test 2: Check DynamoDB
```bash
# List all reports
aws dynamodb scan --table-name ReportsTable --region us-east-1
```

### Test 3: Manually Trigger Batch Email (for testing)
```bash
# Get the Lambda function name
aws lambda list-functions --region us-east-1 | grep SendBatchEmails

# Invoke manually
aws lambda invoke \
  --function-name smart-city-ai-reporter-SendBatchEmailsFunction-XXXXX \
  --region us-east-1 \
  response.json

# Check response
cat response.json
```

### Test 4: Verify Email Sent
Check the department email inbox for the batch report.

### Test 5: Verify Status Changed to REPORTED
```bash
aws dynamodb scan --table-name ReportsTable --region us-east-1
```

Reports should now have status = **REPORTED**.

---

## Architecture Overview

```
┌─────────────────┐
│  Citizen App    │
│  (Frontend)     │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  API Gateway    │
└────────┬────────┘
         │
         ▼
┌─────────────────────────────────────────┐
│           Lambda Functions              │
│  ┌──────────────────────────────────┐  │
│  │ submitReport                     │  │
│  │ → AI Classification (Bedrock)    │  │
│  │ → Store with PENDING_EMAIL       │  │
│  └──────────────────────────────────┘  │
│                                         │
│  ┌──────────────────────────────────┐  │
│  │ sendBatchEmails (Scheduled)      │  │
│  │ → Query PENDING_EMAIL reports    │  │
│  │ → Group by department            │  │
│  │ → Send consolidated emails       │  │
│  │ → Update status to REPORTED      │  │
│  └──────────────────────────────────┘  │
│                                         │
│  ┌──────────────────────────────────┐  │
│  │ manageScheduler                  │  │
│  │ → Admin configures schedule      │  │
│  └──────────────────────────────────┘  │
└─────────────────────────────────────────┘
         │
         ▼
┌─────────────────────────────────────────┐
│  EventBridge Scheduler                  │
│  → Triggers sendBatchEmails weekly      │
└─────────────────────────────────────────┘
         │
         ▼
┌─────────────────────────────────────────┐
│  Storage & Services                     │
│  • DynamoDB (Reports, Departments)      │
│  • S3 (Images)                          │
│  • SES (Emails)                         │
│  • Bedrock (AI Classification)          │
└─────────────────────────────────────────┘
```

---

## Monitoring and Troubleshooting

### View Lambda Logs
```bash
# Get log group name
aws logs describe-log-groups --region us-east-1 | grep smart-city

# Tail logs
aws logs tail /aws/lambda/smart-city-ai-reporter-SendBatchEmailsFunction-XXXXX --follow
```

### Check Scheduler Status
```bash
aws scheduler get-schedule \
  --name smart-city-batch-email-schedule \
  --region us-east-1
```

### View CloudFormation Stack
```bash
aws cloudformation describe-stacks \
  --stack-name smart-city-ai-reporter \
  --region us-east-1
```

---

## Cost Optimization

### Estimated Monthly Costs (1000 reports/month)
- **Lambda**: ~$0.20 (free tier covers most)
- **DynamoDB**: ~$0.25 (on-demand pricing)
- **S3**: ~$0.50 (storage + requests)
- **Bedrock**: ~$0.25 per 1000 images (Claude 3 Haiku)
- **SES**: $0.10 per 1000 emails
- **EventBridge Scheduler**: $0.00 (free tier)

**Total**: ~$1.30/month for 1000 reports

---

## Security Best Practices

### 1. Rotate Access Keys Regularly
```bash
aws iam create-access-key --user-name noor-admin
# Then delete old keys
aws iam delete-access-key --user-name noor-admin --access-key-id OLD_KEY_ID
```

### 2. Enable MFA
1. Go to IAM → Users → noor-admin
2. Security credentials → Assign MFA device

### 3. Review CloudTrail Logs
```bash
aws cloudtrail lookup-events --region us-east-1 --max-items 10
```

### 4. Enable S3 Bucket Encryption
Already configured in template.yaml ✅

---

## Support

For issues or questions:
- Check CloudWatch Logs
- Review DynamoDB tables
- Verify SES email verification status
- Ensure Bedrock model access is enabled

---

## Next Steps

1. ✅ Deploy the system
2. ✅ Configure department mappings
3. ✅ Set batch email schedule
4. ✅ Test end-to-end workflow
5. 🎯 Monitor and optimize
6. 🎯 Request SES production access
7. 🎯 Set up custom domain (optional)

---

**Deployment Complete! 🚀**
