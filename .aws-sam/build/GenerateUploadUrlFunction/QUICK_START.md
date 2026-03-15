# Quick Start Guide - 5 Minutes to Deploy

## Step 1: Get AWS Access Keys (2 minutes)

1. Open browser: https://630596767095.signin.aws.amazon.com/console
2. Login:
   - Username: `noor-admin`
   - Password: `Noor@123`
3. Go to: **IAM** → **Users** → **noor-admin** → **Security credentials**
4. Click **"Create access key"**
5. Choose **"Command Line Interface (CLI)"**
6. Click **"Create access key"**
7. **COPY BOTH**:
   - Access Key ID
   - Secret Access Key

## Step 2: Configure AWS CLI (1 minute)

Open terminal/PowerShell and run:
```bash
aws configure
```

Paste when prompted:
```
AWS Access Key ID: [paste Access Key ID]
AWS Secret Access Key: [paste Secret Access Key]
Default region name: us-east-1
Default output format: json
```

Verify:
```bash
aws sts get-caller-identity
```

Should show: `"Account": "630596767095"`

## Step 3: Deploy (2 minutes)

### Windows
```powershell
.\deploy.ps1
```

### Linux/Mac
```bash
chmod +x deploy.sh
./deploy.sh
```

Wait for deployment to complete (~5-10 minutes).

## Step 4: Enable Bedrock (30 seconds)

1. Go to: https://console.aws.amazon.com/bedrock/
2. Click **"Model access"** (left sidebar)
3. Click **"Manage model access"**
4. Find **"Anthropic - Claude 3 Haiku"**
5. Check the box
6. Click **"Request model access"**

## Step 5: Verify Email (30 seconds)

Run:
```bash
aws ses verify-email-identity --email-address noreply@smartcity.gov --region us-east-1
```

Check your email inbox and **click the verification link**!

## Step 6: Get API Endpoint (10 seconds)

Run:
```bash
aws cloudformation describe-stacks --stack-name smart-city-ai-reporter --region us-east-1 --query 'Stacks[0].Outputs[?OutputKey==`ApiEndpoint`].OutputValue' --output text
```

Copy the URL (e.g., `https://abc123.execute-api.us-east-1.amazonaws.com/Prod/`)

## Step 7: Update Frontend (30 seconds)

Edit `frontend/app.js` (line ~100):
```javascript
const CONFIG = {
    API_BASE_URL: 'https://YOUR_API_ENDPOINT_HERE/Prod'  // Paste your URL, remove trailing slash
};
```

Edit `admin.html` (line ~100):
```javascript
const CONFIG = {
    API_BASE_URL: 'https://YOUR_API_ENDPOINT_HERE/Prod'  // Paste your URL, remove trailing slash
};
```

## Done! 🎉

Your system is now deployed and ready to use!

---

## Next Steps (Optional)

### Add Department Mappings
```bash
curl -X POST https://YOUR_API_ENDPOINT/Prod/departments \
  -H "Content-Type: application/json" \
  -d '{
    "issue_type": "pothole",
    "department_name": "Roads Department",
    "department_email": "roads@city.gov"
  }'
```

### Change Email Schedule
```bash
# Weekly Friday 2 PM
curl -X POST https://YOUR_API_ENDPOINT/Prod/scheduler-config \
  -H "Content-Type: application/json" \
  -d '{
    "frequency": "weekly",
    "day_of_week": "friday",
    "time": "14:00",
    "timezone": "America/New_York"
  }'
```

### Test Batch Email
```bash
# Get function name
aws lambda list-functions --region us-east-1 | grep SendBatchEmails

# Invoke
aws lambda invoke --function-name smart-city-ai-reporter-SendBatchEmailsFunction-XXXXX --region us-east-1 response.json

# View result
cat response.json
```

---

## Troubleshooting

### "AWS CLI not found"
Install: https://aws.amazon.com/cli/

### "SAM CLI not found"
Install: https://aws.amazon.com/serverless/sam/

### "Deployment failed"
Check error message and ensure:
- AWS credentials are correct
- Region is us-east-1
- You have admin permissions

### "Email not sending"
- Verify sender email in SES
- If in SES Sandbox, verify recipient emails too
- Check CloudWatch logs

---

## Support

For detailed documentation, see:
- **DEPLOYMENT_GUIDE.md** - Full deployment guide
- **README.md** - System overview
- **IMPLEMENTATION_SUMMARY.md** - What was implemented

---

**Total Time: ~7 minutes** ⏱️
