# Smart City AI Issue Reporter v2.0

## 🚀 Production-Grade Infrastructure Issue Reporting System

A fully serverless, AI-powered platform for citizens to report infrastructure issues with automated batch email notifications to city departments.

---

## ✨ Key Features

### Core Functionality
- 📸 **Mobile-Friendly Image Capture** - HTML5 camera with GPS watermarking
- 🤖 **AI Classification** - Claude 3 Haiku analyzes images and generates human-readable summaries
- 📧 **Batch Email System** - Scheduled consolidated reports per department
- 🗓️ **Flexible Scheduling** - Admin-configurable weekly/bi-weekly email batches
- 🔄 **Two-Stage Status** - PENDING_EMAIL → REPORTED workflow
- 🗺️ **Admin Dashboard** - Real-time map visualization and management

### Technical Highlights
- ⚡ **100% Serverless** - AWS Lambda, DynamoDB, S3, Bedrock, SES
- 🔐 **Production Security** - IAM roles, encryption at rest, CORS configured
- 📊 **Scalable Architecture** - Handles high concurrent loads
- 💰 **Cost-Effective** - Pay-per-use pricing (~$1.30/month for 1000 reports)
- 🛠️ **Infrastructure as Code** - AWS SAM/CloudFormation

---

## 🏗️ Architecture

```
┌─────────────────┐
│  Citizen App    │  → Capture image with GPS
│  (Frontend)     │  → AI classifies issue
└────────┬────────┘  → Status: PENDING_EMAIL
         │
         ▼
┌─────────────────┐
│  API Gateway    │  → RESTful endpoints
└────────┬────────┘  → CORS enabled
         │
         ▼
┌─────────────────────────────────────────┐
│           Lambda Functions              │
│                                         │
│  submitReport → AI + Store              │
│  sendBatchEmails → Scheduled job        │
│  manageScheduler → Admin config         │
│  manageDepartments → Routing setup      │
└─────────────────────────────────────────┘
         │
         ▼
┌─────────────────────────────────────────┐
│  EventBridge Scheduler                  │
│  → Weekly/Bi-weekly trigger             │
│  → Groups reports by department         │
│  → Sends consolidated emails            │
│  → Updates status to REPORTED           │
└─────────────────────────────────────────┘
         │
         ▼
┌─────────────────────────────────────────┐
│  Storage & AI Services                  │
│  • DynamoDB (Reports, Config)           │
│  • S3 (Image storage)                   │
│  • Bedrock (Claude 3 Haiku)             │
│  • SES (Email delivery)                 │
└─────────────────────────────────────────┘
```

---

## 📋 Prerequisites

### Required Tools
- **AWS CLI** v2.x - [Install Guide](https://aws.amazon.com/cli/)
- **AWS SAM CLI** - [Install Guide](https://aws.amazon.com/serverless/sam/)
- **Node.js** v20.x - [Download](https://nodejs.org/)
- **AWS Account** with programmatic access

### AWS Services Required
- Amazon Bedrock (Claude 3 Haiku model access)
- Amazon SES (verified sender email)
- AWS Lambda, DynamoDB, S3, API Gateway, EventBridge Scheduler

---

## 🚀 Quick Start

### 1. Configure AWS Credentials
```bash
aws configure
```

Enter your:
- Access Key ID
- Secret Access Key
- Region: `us-east-1`
- Output format: `json`

### 2. Install Dependencies
```bash
npm install
```

### 3. Deploy to AWS

**Option A: Automated Script (Recommended)**
```bash
# Linux/Mac
chmod +x deploy.sh
./deploy.sh

# Windows PowerShell
.\deploy.ps1
```

**Option B: Manual Deployment**
```bash
sam build
sam deploy --guided
```

### 4. Enable Bedrock Model Access
1. Go to [AWS Bedrock Console](https://console.aws.amazon.com/bedrock/)
2. Click **"Model access"** → **"Manage model access"**
3. Enable **"Anthropic - Claude 3 Haiku"**
4. Click **"Request model access"**

### 5. Verify SES Email
```bash
aws ses verify-email-identity \
  --email-address noreply@smartcity.gov \
  --region us-east-1
```

Check your email and click the verification link!

### 6. Configure Department Mappings
```bash
# Example: Map pothole to Roads Department
curl -X POST https://YOUR_API_ENDPOINT/Prod/departments \
  -H "Content-Type: application/json" \
  -d '{
    "issue_type": "pothole",
    "department_name": "Roads Department",
    "department_email": "roads@city.gov"
  }'
```

### 7. Update Frontend Configuration
Edit `frontend/app.js` and `admin.html`:
```javascript
const CONFIG = {
    API_BASE_URL: 'https://YOUR_API_ENDPOINT/Prod'
};
```

---

## 📧 Batch Email System

### How It Works
1. **Citizens submit reports** → Status: `PENDING_EMAIL`
2. **Scheduler triggers Lambda** (weekly/bi-weekly)
3. **Lambda queries all PENDING_EMAIL reports**
4. **Groups reports by department**
5. **Sends one consolidated email per department**
6. **Updates all sent reports** → Status: `REPORTED`

### Default Schedule
- **Frequency**: Weekly
- **Day**: Monday
- **Time**: 9:00 AM UTC

### Configure Schedule via API

**Weekly Schedule**
```bash
curl -X POST https://YOUR_API_ENDPOINT/Prod/scheduler-config \
  -H "Content-Type: application/json" \
  -d '{
    "frequency": "weekly",
    "day_of_week": "friday",
    "time": "14:00",
    "timezone": "America/New_York"
  }'
```

**Bi-weekly Schedule**
```bash
curl -X POST https://YOUR_API_ENDPOINT/Prod/scheduler-config \
  -H "Content-Type: application/json" \
  -d '{
    "frequency": "biweekly",
    "time": "09:00",
    "timezone": "UTC"
  }'
```

**Get Current Schedule**
```bash
curl https://YOUR_API_ENDPOINT/Prod/scheduler-config
```

---

## 🧪 Testing

### Manual Batch Email Trigger
```bash
# Get Lambda function name
aws lambda list-functions --region us-east-1 | grep SendBatchEmails

# Invoke manually
aws lambda invoke \
  --function-name smart-city-ai-reporter-SendBatchEmailsFunction-XXXXX \
  --region us-east-1 \
  response.json

# View response
cat response.json
```

### Check Report Status
```bash
aws dynamodb scan \
  --table-name ReportsTable \
  --region us-east-1 \
  --filter-expression "#status = :pending" \
  --expression-attribute-names '{"#status":"status"}' \
  --expression-attribute-values '{":pending":{"S":"PENDING_EMAIL"}}'
```

---

## 📊 API Endpoints

### Public Endpoints
- `GET /upload-url` - Get pre-signed S3 URL for image upload
- `POST /report-issue` - Submit new issue report
- `GET /issues` - List all issues (with optional filters)
- `GET /issue/{id}` - Get single issue details

### Admin Endpoints
- `GET /departments` - List department mappings
- `POST /departments` - Create department mapping
- `GET /scheduler-config` - Get current schedule
- `POST /scheduler-config` - Update schedule
- `PATCH /issue/{id}/status` - Update issue status

---

## 🗂️ Database Schema

### ReportsTable (DynamoDB)
```
report_id (PK)          - UUID
image_key               - S3 object key
latitude                - Number
longitude               - Number
issue_type              - String (pothole, broken_streetlight, etc.)
summary                 - String (AI-generated one-line summary)
confidence_score        - Number (0-1)
department              - String
department_email        - String
status                  - String (PENDING_EMAIL, REPORTED, DUPLICATE, FAILED_AI)
timestamp               - ISO 8601 string
description             - String (optional citizen notes)
image_hash              - String (SHA256 for spam detection)
email_sent_at           - ISO 8601 string (when batch email sent)
```

### DepartmentsTable (DynamoDB)
```
issue_type (PK)         - String
department_name         - String
department_email        - String
```

### ConfigTable (DynamoDB)
```
config_key (PK)         - String
frequency               - String (weekly, biweekly)
day_of_week             - String (monday, tuesday, etc.)
time                    - String (HH:MM format)
timezone                - String (IANA timezone)
schedule_expression     - String (cron expression)
updated_at              - ISO 8601 string
```

---

## 💰 Cost Estimate

### Monthly Costs (1000 reports/month)
| Service | Usage | Cost |
|---------|-------|------|
| Lambda | ~5000 invocations | $0.20 |
| DynamoDB | On-demand reads/writes | $0.25 |
| S3 | Storage + requests | $0.50 |
| Bedrock | 1000 images (Claude 3 Haiku) | $0.25 |
| SES | ~50 emails | $0.01 |
| EventBridge Scheduler | 4-8 invocations | $0.00 |
| **Total** | | **~$1.30/month** |

*Costs may vary based on actual usage and AWS region*

---

## 🔒 Security Features

- ✅ IAM roles with least-privilege access
- ✅ S3 bucket encryption at rest
- ✅ DynamoDB encryption at rest
- ✅ CORS configured for API Gateway
- ✅ Pre-signed URLs with expiration (1 hour)
- ✅ SHA256 image hashing for spam detection
- ✅ Rate limiting (10 requests/min per IP)
- ✅ No authentication required (frictionless public reporting)

---

## 📝 Environment Variables

All Lambda functions have access to:
```
REPORTS_TABLE_NAME          - DynamoDB table for reports
DEPARTMENTS_TABLE_NAME      - DynamoDB table for department mappings
CONFIG_TABLE_NAME           - DynamoDB table for system config
UPLOAD_BUCKET_NAME          - S3 bucket for images
SES_SENDER_EMAIL            - Verified sender email address
BEDROCK_MODEL_ID            - Claude 3 Haiku model ID
BATCH_EMAIL_SCHEDULE_NAME   - EventBridge Scheduler name
AWS_REGION                  - Deployment region (us-east-1)
```

---

## 🐛 Troubleshooting

### Issue: Bedrock classification fails
**Solution**: Ensure Claude 3 Haiku model access is enabled in Bedrock console

### Issue: Emails not sending
**Solution**: 
1. Verify sender email in SES
2. If in SES Sandbox, verify recipient emails too
3. Check CloudWatch logs for errors

### Issue: Scheduler not triggering
**Solution**:
```bash
aws scheduler get-schedule \
  --name smart-city-batch-email-schedule \
  --region us-east-1
```
Verify State is "ENABLED"

### Issue: Frontend can't connect to API
**Solution**: Check CORS configuration and update API endpoint in frontend files

---

## 📚 Documentation

- [Deployment Guide](DEPLOYMENT_GUIDE.md) - Detailed step-by-step deployment
- [Architecture Diagram](design.md) - System design documentation
- [Requirements](requirements.md) - Functional and non-functional requirements

---

## 🤝 Contributing

This is a production system. For changes:
1. Test locally with SAM Local
2. Deploy to dev environment first
3. Run integration tests
4. Deploy to production

---

## 📄 License

MIT License - See LICENSE file for details

---

## 🆘 Support

For issues or questions:
1. Check CloudWatch Logs
2. Review DynamoDB tables
3. Verify SES email verification
4. Ensure Bedrock model access

---

## 🎯 Roadmap

- [ ] Mobile app (iOS/Android)
- [ ] Real-time notifications (WebSocket)
- [ ] Advanced analytics dashboard
- [ ] Multi-language support
- [ ] Custom domain with SSL
- [ ] Automated testing suite

---

**Built with ❤️ for Smart Cities**

*Powered by AWS Serverless, Amazon Bedrock, and Claude 3 Haiku*
