# SECURITY SPECIFICATION
## Smart City AI Issue Reporter - Security Architecture & Implementation Requirements

**Document Version:** 1.0  
**Date:** 2024  
**Classification:** Internal - Security Architecture  
**Status:** CRITICAL GAPS IDENTIFIED

---

## EXECUTIVE SUMMARY

### Critical Security Findings

**SEVERITY: HIGH** - The current implementation has **NO AUTHENTICATION OR AUTHORIZATION** despite security requirements specifying JWT-based authentication and RBAC. This creates severe security vulnerabilities for admin endpoints.

**Gap Analysis:**
- ❌ **Authentication:** REQUIRED (JWT) → NOT IMPLEMENTED
- ❌ **Authorization:** REQUIRED (RBAC) → NOT IMPLEMENTED  
- ⚠️ **Input Validation:** REQUIRED → PARTIALLY IMPLEMENTED
- ⚠️ **Rate Limiting:** REQUIRED → BASIC IMPLEMENTATION (API Gateway only)
- ⚠️ **Secrets Management:** REQUIRED → PARTIALLY IMPLEMENTED
- ❌ **Dependency Scanning:** REQUIRED → NOT IMPLEMENTED
- ⚠️ **API Logging:** REQUIRED → BASIC (CloudWatch only)
- ✅ **Encryption at Rest:** IMPLEMENTED (S3, DynamoDB)
- ✅ **IAM Least Privilege:** IMPLEMENTED

---

## 1. AUTHENTICATION ARCHITECTURE

### 1.1 Current State: NO AUTHENTICATION
**Risk Level:** 🔴 CRITICAL


**Current Implementation:**
- Public endpoints: NO authentication (by design for citizen reporting)
- Admin endpoints: NO authentication (CRITICAL VULNERABILITY)
- All API endpoints are publicly accessible

**Exposed Admin Endpoints:**
```
POST /departments          - Anyone can create department mappings
POST /scheduler-config     - Anyone can modify email schedules
PATCH /issue/{id}/status   - Anyone can update issue status
```

### 1.2 Required Implementation: JWT-Based Authentication

**Architecture Requirements:**

#### A. Token Service (New Lambda Function Required)
```
POST /auth/login
- Input: { email, password }
- Output: { access_token, refresh_token, expires_in }
- Access Token: JWT, 15-minute expiration
- Refresh Token: Opaque token, 7-day expiration, stored in DynamoDB
```

```
POST /auth/refresh
- Input: { refresh_token }
- Output: { access_token, expires_in }
- Validates refresh token against DynamoDB
- Issues new access token
```

```
POST /auth/logout
- Input: { refresh_token }
- Invalidates refresh token in DynamoDB
```

#### B. JWT Token Structure
```json
{
  "sub": "user_id",
  "email": "admin@city.gov",
  "role": "admin",
  "iat": 1234567890,
  "exp": 1234568790,
  "iss": "smart-city-api"
}
```


#### C. JWT Signing & Verification
- **Algorithm:** RS256 (RSA with SHA-256)
- **Key Storage:** AWS Secrets Manager
- **Key Rotation:** Every 90 days (automated)
- **Library:** `jsonwebtoken` (Node.js)

**Implementation Pattern:**
```javascript
// JWT Verification Middleware (Lambda Authorizer)
const jwt = require('jsonwebtoken');
const { SecretsManagerClient, GetSecretValueCommand } = require('@aws-sdk/client-secrets-manager');

async function verifyToken(token) {
  const publicKey = await getPublicKeyFromSecretsManager();
  return jwt.verify(token, publicKey, { 
    algorithms: ['RS256'],
    issuer: 'smart-city-api'
  });
}
```

#### D. Lambda Authorizer (API Gateway)
**Required:** Custom Lambda Authorizer for protected endpoints

**Flow:**
1. Client sends request with `Authorization: Bearer <token>`
2. API Gateway invokes Lambda Authorizer
3. Authorizer validates JWT signature and expiration
4. Returns IAM policy (Allow/Deny) + user context
5. API Gateway caches policy for 5 minutes

**Endpoints Requiring Authentication:**
- `POST /departments` → Admin only
- `POST /scheduler-config` → Admin only
- `PATCH /issue/{id}/status` → Admin only
- `GET /admin/*` → Admin only

**Public Endpoints (No Auth):**
- `POST /report-issue` → Public (citizen reporting)
- `GET /upload-url` → Public
- `GET /issues` → Public (read-only)
- `GET /issue/{id}` → Public (read-only)


---

## 2. AUTHORIZATION MODEL (RBAC)

### 2.1 Current State: NO AUTHORIZATION
**Risk Level:** 🔴 CRITICAL

**Current Implementation:** None. All endpoints are accessible to anyone.

### 2.2 Required Implementation: Role-Based Access Control

#### A. User Roles

| Role | Permissions | Use Case |
|------|-------------|----------|
| **Admin** | Full access to all endpoints | City IT administrators |
| **User** | Read-only access to reports | Department staff, analysts |
| **Public** | Submit reports, view public data | Citizens |

#### B. Permission Matrix

| Endpoint | Public | User | Admin |
|----------|--------|------|-------|
| `POST /report-issue` | ✅ | ✅ | ✅ |
| `GET /upload-url` | ✅ | ✅ | ✅ |
| `GET /issues` | ✅ | ✅ | ✅ |
| `GET /issue/{id}` | ✅ | ✅ | ✅ |
| `PATCH /issue/{id}/status` | ❌ | ❌ | ✅ |
| `POST /departments` | ❌ | ❌ | ✅ |
| `GET /departments` | ❌ | ✅ | ✅ |
| `POST /scheduler-config` | ❌ | ❌ | ✅ |
| `GET /scheduler-config` | ❌ | ✅ | ✅ |

#### C. User Management Database

**New DynamoDB Table Required:** `UsersTable`

```
Schema:
- user_id (PK) - UUID
- email - String (unique)
- password_hash - String (bcrypt, cost factor 12)
- role - String (admin, user)
- created_at - ISO 8601 timestamp
- last_login - ISO 8601 timestamp
- status - String (active, suspended)
```


**New DynamoDB Table Required:** `RefreshTokensTable`

```
Schema:
- token_id (PK) - UUID
- user_id - UUID (GSI)
- token_hash - String (SHA256)
- expires_at - Number (Unix timestamp, TTL enabled)
- created_at - ISO 8601 timestamp
- revoked - Boolean
```

#### D. Authorization Enforcement

**Lambda Authorizer Response:**
```json
{
  "principalId": "user_id",
  "policyDocument": {
    "Version": "2012-10-17",
    "Statement": [{
      "Action": "execute-api:Invoke",
      "Effect": "Allow",
      "Resource": "arn:aws:execute-api:region:account:api-id/stage/method/path"
    }]
  },
  "context": {
    "userId": "user_id",
    "email": "admin@city.gov",
    "role": "admin"
  }
}
```

**Handler-Level Enforcement:**
```javascript
// In each protected Lambda handler
exports.handler = async (event) => {
  const userRole = event.requestContext.authorizer.role;
  
  if (userRole !== 'admin') {
    return {
      statusCode: 403,
      body: JSON.stringify({ message: 'Forbidden: Admin access required' })
    };
  }
  
  // Continue with handler logic
};
```


---

## 3. INPUT VALIDATION & INJECTION PREVENTION

### 3.1 Current State: PARTIAL VALIDATION
**Risk Level:** 🟡 MEDIUM

**Current Issues:**
- ✅ JSON parsing with try-catch
- ❌ No schema validation
- ❌ No input sanitization
- ❌ No length limits on text fields
- ❌ No coordinate validation (latitude/longitude)
- ❌ No email format validation

### 3.2 Required Implementation: Comprehensive Input Validation

#### A. Schema Validation Library
**Required:** Install `joi` or `ajv` for schema validation

```bash
npm install joi
```

#### B. Validation Schemas

**Report Submission Schema:**
```javascript
const Joi = require('joi');

const reportSchema = Joi.object({
  report_id: Joi.string().uuid().required(),
  image_key: Joi.string().pattern(/^[a-zA-Z0-9\-_\/\.]+$/).max(255).required(),
  latitude: Joi.number().min(-90).max(90).required(),
  longitude: Joi.number().min(-180).max(180).required(),
  description: Joi.string().max(1000).allow('').optional()
});
```

**Department Mapping Schema:**
```javascript
const departmentSchema = Joi.object({
  issue_type: Joi.string().pattern(/^[a-z_]+$/).max(50).required(),
  department_name: Joi.string().max(100).required(),
  department_email: Joi.string().email().required()
});
```


**Scheduler Config Schema:**
```javascript
const schedulerSchema = Joi.object({
  frequency: Joi.string().valid('weekly', 'biweekly').required(),
  day_of_week: Joi.string().valid('monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday').when('frequency', {
    is: 'weekly',
    then: Joi.required(),
    otherwise: Joi.optional()
  }),
  time: Joi.string().pattern(/^([01]\d|2[0-3]):([0-5]\d)$/).required(),
  timezone: Joi.string().max(50).optional()
});
```

#### C. OWASP Top 10 Protection

**1. SQL Injection Prevention**
- ✅ **Status:** NOT APPLICABLE (DynamoDB NoSQL, parameterized queries)
- **Implementation:** DynamoDB SDK uses parameterized queries by default

**2. XSS (Cross-Site Scripting) Prevention**
- ⚠️ **Current Risk:** User-provided `description` field not sanitized
- **Required:** HTML entity encoding for all user inputs displayed in emails/UI

```javascript
const sanitizeHtml = require('sanitize-html');

function sanitizeInput(text) {
  return sanitizeHtml(text, {
    allowedTags: [],
    allowedAttributes: {}
  });
}
```

**3. Command Injection Prevention**
- ✅ **Status:** LOW RISK (no shell commands executed)
- **Validation:** Ensure no `child_process` or `exec` calls with user input


**4. NoSQL Injection Prevention**
- ⚠️ **Current Risk:** DynamoDB queries use string interpolation
- **Required:** Validate all query parameters

```javascript
// VULNERABLE (Current)
const params = {
  KeyConditionExpression: `#status = :${userInput}`
};

// SECURE (Required)
const allowedStatuses = ['PENDING_EMAIL', 'REPORTED', 'DUPLICATE'];
if (!allowedStatuses.includes(userInput)) {
  throw new Error('Invalid status');
}
```

**5. Path Traversal Prevention**
- ⚠️ **Current Risk:** `image_key` parameter not validated
- **Required:** Whitelist allowed characters

```javascript
function validateImageKey(key) {
  // Only allow alphanumeric, hyphens, underscores, forward slashes, dots
  if (!/^[a-zA-Z0-9\-_\/\.]+$/.test(key)) {
    throw new Error('Invalid image key format');
  }
  // Prevent directory traversal
  if (key.includes('..')) {
    throw new Error('Path traversal detected');
  }
  return true;
}
```

#### D. Request Size Limits

**API Gateway Configuration Required:**
```yaml
# template.yaml addition
Globals:
  Api:
    MaximumPayloadSize: 10485760  # 10 MB (for image uploads)
```

**Lambda-Level Validation:**
```javascript
const MAX_DESCRIPTION_LENGTH = 1000;
const MAX_IMAGE_SIZE = 10 * 1024 * 1024; // 10 MB

if (description && description.length > MAX_DESCRIPTION_LENGTH) {
  return { statusCode: 413, body: 'Description too long' };
}
```


---

## 4. API SECURITY & RATE LIMITING

### 4.1 Current State: BASIC PROTECTION
**Risk Level:** 🟡 MEDIUM

**Current Implementation:**
- ✅ CORS configured (wildcard `*` - too permissive)
- ✅ API Gateway default throttling (10,000 req/sec)
- ❌ No per-IP rate limiting
- ❌ No per-user rate limiting
- ❌ No request logging beyond CloudWatch

### 4.2 Required Implementation: Enhanced API Protection

#### A. Rate Limiting Strategy

**Tier 1: API Gateway Throttling (Global)**
```yaml
# template.yaml
Globals:
  Api:
    ThrottleSettings:
      BurstLimit: 100      # Max concurrent requests
      RateLimit: 50        # Requests per second
```

**Tier 2: Per-IP Rate Limiting (Lambda)**
**Required:** Implement DynamoDB-based rate limiter

```javascript
// New utility: src/utils/rateLimiter.js
const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, GetCommand, PutCommand } = require('@aws-sdk/lib-dynamodb');

const dynamoDb = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const RATE_LIMIT_TABLE = 'RateLimitTable';

async function checkRateLimit(ipAddress, endpoint, limit = 10, windowSeconds = 60) {
  const key = `${ipAddress}:${endpoint}`;
  const now = Math.floor(Date.now() / 1000);
  const windowStart = now - windowSeconds;
  
  const result = await dynamoDb.send(new GetCommand({
    TableName: RATE_LIMIT_TABLE,
    Key: { key }
  }));
  
  if (result.Item) {
    const requests = result.Item.requests.filter(ts => ts > windowStart);
    
    if (requests.length >= limit) {
      return { allowed: false, retryAfter: windowSeconds };
    }
    
    requests.push(now);
    await dynamoDb.send(new PutCommand({
      TableName: RATE_LIMIT_TABLE,
      Item: { key, requests, ttl: now + windowSeconds }
    }));
    
    return { allowed: true };
  }
  
  await dynamoDb.send(new PutCommand({
    TableName: RATE_LIMIT_TABLE,
    Item: { key, requests: [now], ttl: now + windowSeconds }
  }));
  
  return { allowed: true };
}
```


**New DynamoDB Table Required:** `RateLimitTable`
```
Schema:
- key (PK) - String (format: "IP:endpoint")
- requests - List of Numbers (Unix timestamps)
- ttl - Number (DynamoDB TTL attribute)
```

**Rate Limit Configuration:**
| Endpoint | Limit | Window | Authenticated |
|----------|-------|--------|---------------|
| `POST /report-issue` | 10 req | 60 sec | No |
| `GET /upload-url` | 20 req | 60 sec | No |
| `GET /issues` | 100 req | 60 sec | No |
| `POST /departments` | 50 req | 60 sec | Yes (Admin) |
| `POST /scheduler-config` | 10 req | 60 sec | Yes (Admin) |

#### B. CORS Configuration (Restrictive)

**Current (Insecure):**
```javascript
"Access-Control-Allow-Origin": "*"  // Allows ANY domain
```

**Required (Secure):**
```javascript
const ALLOWED_ORIGINS = [
  'https://smartcity.gov',
  'https://www.smartcity.gov',
  'https://admin.smartcity.gov'
];

function getCorsHeaders(event) {
  const origin = event.headers?.origin || event.headers?.Origin;
  
  if (ALLOWED_ORIGINS.includes(origin)) {
    return {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "GET,POST,PATCH,OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type,Authorization",
      "Access-Control-Allow-Credentials": "true"
    };
  }
  
  return {
    "Access-Control-Allow-Origin": "https://smartcity.gov",
    "Access-Control-Allow-Methods": "GET,POST,PATCH,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type,Authorization"
  };
}
```


#### C. API Request Logging & Monitoring

**Required:** Structured logging with security events

```javascript
// New utility: src/utils/securityLogger.js
function logSecurityEvent(event, context, details) {
  const logEntry = {
    timestamp: new Date().toISOString(),
    requestId: context.requestId,
    sourceIp: event.requestContext?.identity?.sourceIp,
    userAgent: event.headers?.['User-Agent'],
    method: event.httpMethod,
    path: event.path,
    userId: event.requestContext?.authorizer?.userId || 'anonymous',
    ...details
  };
  
  console.log(JSON.stringify(logEntry));
}

// Usage examples:
logSecurityEvent(event, context, { 
  type: 'AUTH_FAILURE', 
  reason: 'Invalid JWT signature' 
});

logSecurityEvent(event, context, { 
  type: 'RATE_LIMIT_EXCEEDED', 
  endpoint: '/report-issue' 
});

logSecurityEvent(event, context, { 
  type: 'UNAUTHORIZED_ACCESS', 
  attemptedResource: '/departments' 
});
```

**CloudWatch Alarms Required:**
- Failed authentication attempts > 10/min
- Rate limit violations > 50/min
- 5xx errors > 5/min
- Unauthorized access attempts > 20/min


---

## 5. DATA PROTECTION & ENCRYPTION

### 5.1 Current State: PARTIAL ENCRYPTION
**Risk Level:** 🟢 LOW (but improvements needed)

**Current Implementation:**
- ✅ S3 encryption at rest (default SSE-S3)
- ✅ DynamoDB encryption at rest (AWS managed keys)
- ❌ No encryption in transit validation
- ❌ No data masking in logs
- ❌ No PII handling policy

### 5.2 Required Implementation: Enhanced Data Protection

#### A. Encryption in Transit

**API Gateway HTTPS Enforcement:**
```yaml
# template.yaml
Globals:
  Api:
    EndpointConfiguration: REGIONAL
    MinimumCompressionSize: 1024
    # HTTPS only (enforced by default)
```

**S3 Pre-Signed URL Security:**
```javascript
// Current: 1 hour expiration (GOOD)
// Add: HTTPS-only enforcement
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');

const command = new PutObjectCommand({
  Bucket: process.env.UPLOAD_BUCKET_NAME,
  Key: imageKey,
  ContentType: 'image/jpeg'
});

const url = await getSignedUrl(s3Client, command, { 
  expiresIn: 3600,  // 1 hour
  signableHeaders: new Set(['host'])  // Prevent header tampering
});
```


#### B. Enhanced S3 Bucket Security

**Required CloudFormation Updates:**
```yaml
UploadBucket:
  Type: AWS::S3::Bucket
  Properties:
    BucketName: !Sub "smart-city-reports-${AWS::AccountId}-${AWS::Region}"
    
    # Current (GOOD)
    PublicAccessBlockConfiguration:
      BlockPublicAcls: true
      BlockPublicPolicy: true
      IgnorePublicAcls: true
      RestrictPublicBuckets: true
    
    # REQUIRED ADDITIONS:
    BucketEncryption:
      ServerSideEncryptionConfiguration:
        - ServerSideEncryptionByDefault:
            SSEAlgorithm: AES256  # Or aws:kms for customer-managed keys
    
    VersioningConfiguration:
      Status: Enabled  # Protect against accidental deletion
    
    LifecycleConfiguration:
      Rules:
        - Id: DeleteOldImages
          Status: Enabled
          ExpirationInDays: 365  # Retain images for 1 year
          NoncurrentVersionExpirationInDays: 30
    
    LoggingConfiguration:
      DestinationBucketName: !Ref S3AccessLogsBucket
      LogFilePrefix: smart-city-uploads/
```

**New S3 Bucket Required:** `S3AccessLogsBucket` for audit trails


#### C. PII Data Handling

**Identified PII in System:**
- Email addresses (department contacts, user accounts)
- GPS coordinates (citizen location)
- Image metadata (EXIF data may contain personal info)

**Required Protections:**

1. **Email Masking in Logs:**
```javascript
function maskEmail(email) {
  const [local, domain] = email.split('@');
  return `${local.substring(0, 2)}***@${domain}`;
}

// In logging:
console.log(`Email sent to ${maskEmail(departmentEmail)}`);
```

2. **GPS Coordinate Precision Limiting:**
```javascript
// Reduce precision to ~100m radius for privacy
function sanitizeCoordinates(lat, lon) {
  return {
    latitude: Math.round(lat * 1000) / 1000,   // 3 decimal places
    longitude: Math.round(lon * 1000) / 1000
  };
}
```

3. **Image EXIF Stripping:**
```javascript
// Required: Install exif-remover
const removeExif = require('exif-remover');

async function processImage(imageBuffer) {
  return removeExif(imageBuffer);
}
```

#### D. Data Retention Policy

**Required DynamoDB TTL Configuration:**
```yaml
ReportsTable:
  Type: AWS::DynamoDB::Table
  Properties:
    TimeToLiveSpecification:
      AttributeName: ttl
      Enabled: true
```

**Retention Rules:**
- Reports: 2 years (compliance requirement)
- Refresh tokens: 7 days (auto-expire)
- Rate limit records: 1 hour (auto-expire)
- Audit logs: 1 year (CloudWatch retention)

