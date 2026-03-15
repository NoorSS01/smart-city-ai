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

