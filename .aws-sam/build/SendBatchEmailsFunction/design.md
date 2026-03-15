# Smart City AI Issue Reporter — System Design v2.0

## 1. System Architecture

The Smart City AI Issue Reporter uses a fully serverless, event-driven architecture on AWS with **scheduled batch email processing**. It consists of a mobile-friendly web application for citizens, an administrative web dashboard for city officials, and a serverless backend connecting various AWS managed services. Deployment target is the **us-east-1** region for Amazon Bedrock compatibility.

**High-Level Architecture flow:**
`Mobile Web Application -> Amazon API Gateway -> AWS Lambda -> (Amazon S3, Amazon Bedrock, Amazon DynamoDB, Amazon SES) <- EventBridge Scheduler`

## 2. AWS Services and Responsibilities

* **Amazon S3:** Securely stores uploaded image files and provides a unique URL for each image. The bucket handles CORS configuration (`PUT` method, `*` headers, frontend origin, expose `ETag`) to accept browser uploads via pre-signed URLs.
* **AWS Lambda:** Hosts the backend logic, coordinating image uploads, AI invocations, data persistence, and batch email notifications.
* **Amazon DynamoDB:** A highly scalable NoSQL database for storing structured issue report data, department mappings, and system configuration.
* **Amazon SES (Simple Email Service):** Sends automated, consolidated batch email reports to city departments on a scheduled basis.
* **Amazon Bedrock:** Serves as the AI engine, analyzing image payloads to determine the issue category, confidence score, and generating human-readable summaries.
* **Amazon API Gateway:** Acts as the unified entry point for the frontend, securely routing HTTP requests to corresponding Lambda functions.
* **Amazon EventBridge Scheduler:** Triggers the batch email Lambda function on a configurable schedule (weekly or bi-weekly).

## 3. Data Flow

### Report Submission Flow
1. **Capture & Client-Side Watermarking:** The citizen's mobile web app requests HTML5 GPS location. If denied, submission is blocked. Upon capturing an image, the frontend generates a unique `report_id` (UUID). The frontend uses the HTML5 Canvas API to embed a visible watermark onto the image (Report ID, Timestamp, Lat/Lng, "Captured via Smart City AI Reporter").
2. **Pre-Signed URL Generation:** The frontend requests a pre-signed S3 upload URL from the backend API. A Lambda function generates and returns the URL.
3. **Direct S3 Upload:** The frontend uploads the watermarked image directly to **Amazon S3** using the pre-signed URL.
4. **API Request (Rate Limited):** The user submits the metadata (report_id, coordinates, description, image key) via Amazon API Gateway, which throttles requests to a maximum of 10 submissions per minute per IP.
5. **AI Analysis:** 
   - The Lambda function sends the uploaded image to **Amazon Bedrock** (using image bytes).
   - Bedrock returns the issue classification, confidence score, and a **one-line human-readable summary**.
6. **Failure Handling & Duplicate Detection:** If classification fails or confidence is too low, the `issue_type` defaults to `"manual_review_required"`, and the status becomes `"FAILED_AI"`. Otherwise, the Lambda function queries **Amazon DynamoDB** to detect potential duplicates (same issue type, within 20 meters, submitted in the past 2 hours), flagging the report if found.
7. **Routing Logic:** The Lambda function determines the responsible department based on the Bedrock classification or assigns it to a general review department if classification failed.
8. **Persistence:** The Lambda function saves the complete report (including S3 URL, AI results, summary, location, and department) to **Amazon DynamoDB** with status **PENDING_EMAIL**.
9. **No Immediate Email:** Reports are queued in PENDING_EMAIL status for batch processing.

### Batch Email Flow (Scheduled)
10. **Scheduler Trigger:** EventBridge Scheduler triggers the batch email Lambda function on a configurable schedule (default: weekly Monday 9 AM UTC).
11. **Query Pending Reports:** Lambda queries all reports with status = PENDING_EMAIL from DynamoDB using GSI1 (status + timestamp index).
12. **Group by Department:** Reports are grouped by department_email.
13. **Send Consolidated Emails:** One email per department containing all pending reports with metadata (issue type, summary, location, image link, Google Maps link).
14. **Update Status:** All successfully emailed reports are updated to status = REPORTED with email_sent_at timestamp.
15. **Dashboard Access:** The administrative dashboard polls or requests data via API Gateway, fetching records from DynamoDB to display on a map. Administrators can open the issue location directly in Google Maps navigation from the dashboard.

## 4. Database Schema

### Table: `Reports` (Amazon DynamoDB)

| Field | Type | Description |
| :--- | :--- | :--- |
| `report_id` | String (UUID) | Primary Key. Unique identifier for the report. |
| `image_key` | String | S3 object key of the captured image. |
| `latitude` | Number | GPS latitude coordinate. |
| `longitude` | Number | GPS longitude coordinate. |
| `address` | String | (Optional) Reverse-geocoded address. |
| `issue_type` | String | AI-classified category (e.g., pothole, streetlight). |
| `summary` | String | AI-generated one-line human-readable summary. |
| `confidence_score` | Number | AI classification confidence percentage/score. |
| `department` | String | The mapped city department responsible for the issue. |
| `department_email` | String | Email address of the responsible department. |
| `timestamp` | String (ISO 8601)| The time the report was created. |
| `status` | String | Current state: `PENDING_EMAIL`, `REPORTED`, `DUPLICATE`, `FAILED_AI`, `IN_PROGRESS`, `RESOLVED`. |
| `image_hash` | String | SHA256 hash for spam detection. |
| `email_sent_at` | String (ISO 8601) | Timestamp when batch email was sent. |
| `description` | String | (Optional) Citizen-provided notes. |

**Global Secondary Index (GSI1):**
- Partition Key: `status`
- Sort Key: `timestamp`
- Purpose: Efficiently query all PENDING_EMAIL reports for batch processing

### Table: `DepartmentsTable` (Amazon DynamoDB)

| Field | Type | Description |
| :--- | :--- | :--- |
| `issue_type` | String | Primary Key. AI classification category. |
| `department_name` | String | Human-readable department name. |
| `department_email` | String | Email address for routing. |

### Table: `ConfigTable` (Amazon DynamoDB)

| Field | Type | Description |
| :--- | :--- | :--- |
| `config_key` | String | Primary Key (e.g., "batch_email_schedule"). |
| `frequency` | String | "weekly" or "biweekly". |
| `day_of_week` | String | Day for weekly schedule (e.g., "monday"). |
| `time` | String | Time in HH:MM format. |
| `timezone` | String | IANA timezone (e.g., "America/New_York"). |
| `schedule_expression` | String | EventBridge cron expression. |
| `updated_at` | String (ISO 8601) | Last update timestamp. |

## 5. API Design

All endpoints are exposed via **Amazon API Gateway** and must have **CORS enabled** to allow proper communication with the frontend application.

### `GET /upload-url`
* **Description:** Requests a pre-signed S3 URL for direct image upload.
* **Response:** `200 OK` with the `upload_url` and `object_key`.

### `POST /report-issue`
* **Description:** Accepts a new issue report metadata from a citizen after the S3 image upload.
* **Payload:** `report_id`, `latitude`, `longitude`, `description` (optional), `image_key`.
* **Response:** `201 Created` with the AI classification summary and status (PENDING_EMAIL).

### `GET /issues`
* **Description:** Retrieves a list of issues for the dashboard.
* **Query Params:** `status`, `issue_type` (for filtering).
* **Response:** `200 OK` with an array of Report objects.

### `GET /issue/{id}`
* **Description:** Retrieves the full details of a specific issue.
* **Response:** `200 OK` with a single Report object.

### `PATCH /issue/{id}/status`
* **Description:** Updates the status of an existing issue.
* **Payload:** `{ "status": "IN_PROGRESS" }`
* **Response:** `200 OK`

### `GET /departments`
* **Description:** Retrieves all department mappings.
* **Response:** `200 OK` with array of department objects.

### `POST /departments`
* **Description:** Creates a new department mapping.
* **Payload:** `{ "issue_type": "pothole", "department_name": "Roads", "department_email": "roads@city.gov" }`
* **Response:** `201 Created`

### `GET /scheduler-config`
* **Description:** Gets the current batch email schedule configuration.
* **Response:** `200 OK` with schedule details.

### `POST /scheduler-config`
* **Description:** Updates the batch email schedule.
* **Payload:** `{ "frequency": "weekly", "day_of_week": "friday", "time": "14:00", "timezone": "UTC" }`
* **Response:** `200 OK`

## 6. AI Classification Workflow

1. A Lambda function receives the citizen's uploaded image via API Gateway.
2. Lambda constructs a payload formatted for **Amazon Bedrock** (passing image bytes to Claude 3 Haiku).
3. A prompt instructs the model to classify the image into predefined categories: *pothole, broken_streetlight, garbage_accumulation, road_damage, water_leakage, fallen_tree, other*.
4. Bedrock analyzes the image and returns a JSON response containing:
   - `issue_type`: Classification category
   - `confidence_score`: Confidence level (0-1)
   - `department`: Suggested department
   - `summary`: **One-line human-readable description of the issue**
5. The system validates if the `confidence_score` meets the minimum threshold. If the API fails or confidence is too low, the system falls back: `issue_type` = `"manual_review_required"` and `status` = `"FAILED_AI"`.

## 7. Batch Email Notification Workflow

1. **EventBridge Scheduler** triggers the `sendBatchEmails` Lambda function on a configurable schedule (default: weekly Monday 9 AM UTC).
2. Lambda queries DynamoDB for all reports with `status = PENDING_EMAIL` using GSI1.
3. Reports are grouped by `department_email`.
4. For each department, Lambda constructs a **consolidated email** containing:
   - Total number of issues
   - Table with all reports including:
     - Issue type
     - AI-generated summary
     - Confidence score
     - Location (lat/lng)
     - Google Maps link
     - Image evidence link (S3)
     - Timestamp
     - Citizen notes
5. Lambda sends the email via **Amazon SES** to the department email.
6. After successful email delivery, Lambda updates all processed reports:
   - `status` = `REPORTED`
   - `email_sent_at` = current timestamp
7. Reports are removed from the PENDING_EMAIL queue and will not be sent again.

## 8. Scheduler Configuration

Administrators can configure the batch email schedule via the `/scheduler-config` API endpoint:

**Supported Frequencies:**
- **Weekly**: Specify day of week (Monday-Sunday) and time
- **Bi-weekly**: Every 14 days at specified time

**Timezone Support:**
- Any IANA timezone (e.g., "America/New_York", "Europe/London", "UTC")

**Example Configurations:**
- Weekly Monday 9 AM UTC: `cron(0 9 ? * MON *)`
- Weekly Friday 2 PM EST: `cron(0 14 ? * FRI *)` with timezone "America/New_York"
- Bi-weekly: `rate(14 days)`

## 9. Architecture Diagram (Conceptual)

```
Citizen Mobile Web App
        │
        ▼
Amazon API Gateway
        │
        ▼
AWS Lambda (submitReport)
   │       │        │
   ▼       ▼        ▼
Amazon S3  Amazon Bedrock  DynamoDB
   │                          │ (status: PENDING_EMAIL)
   │                          │
   │                          ▼
   │                   EventBridge Scheduler
   │                          │ (weekly/bi-weekly)
   │                          ▼
   │                   AWS Lambda (sendBatchEmails)
   │                          │
   │                          ▼
   │                   Group by Department
   │                          │
   │                          ▼
   └──────────────────> Amazon SES
                              │ (consolidated emails)
                              ▼
                       City Departments
                              │
                              ▼
                       DynamoDB (status: REPORTED)
                              │
                              ▼
                       Admin Dashboard
```

## 10. Status Lifecycle

```
PENDING_EMAIL → (Batch Email Sent) → REPORTED
      ↓
   DUPLICATE (if duplicate detected)
      ↓
   FAILED_AI (if AI classification fails)
      ↓
   IN_PROGRESS (admin updates)
      ↓
   RESOLVED (admin updates)
```

## 11. Security & Compliance

- **IAM Roles**: Least-privilege access for all Lambda functions
- **Encryption**: DynamoDB and S3 encryption at rest
- **CORS**: Configured for frontend domain
- **Rate Limiting**: API Gateway throttling (10 req/min per IP)
- **Spam Protection**: SHA256 image hashing (5-minute window)
- **Pre-signed URLs**: 1-hour expiration
- **No Authentication**: Frictionless public reporting

## 12. Scalability & Performance

- **Serverless**: Auto-scales with demand
- **DynamoDB**: On-demand billing, unlimited scale
- **S3**: Unlimited storage, high availability
- **Lambda**: Concurrent execution up to account limits
- **Bedrock**: Managed AI service, no infrastructure
- **EventBridge Scheduler**: Reliable, managed scheduling

## 13. Cost Optimization

- **On-demand pricing**: Pay only for what you use
- **Batch processing**: Reduces email costs (1 email per department vs. 1 per report)
- **Direct S3 uploads**: Reduces Lambda execution time and API Gateway data transfer
- **Efficient queries**: GSI for fast PENDING_EMAIL lookups
- **Haiku model**: Most cost-effective Claude 3 variant