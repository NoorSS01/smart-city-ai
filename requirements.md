# Smart City AI Issue Reporter — Requirements Specification

## 1. User Stories

### Citizens
* As a citizen, I want to capture and upload images of infrastructure issues so that the city can fix them.
* As a citizen, I want my location to be automatically attached to the report so I don't have to enter it manually.
* As a citizen, I want to optionally provide a text description for more context.

### City Administrators
* As a city administrator, I want to view a real-time dashboard of reported issues on a city map so I can monitor infrastructure problems.
* As a city administrator, I want to filter issues by type to quickly focus on specific categories (e.g., potholes, water leaks).
* As a city administrator, I want to track the status of issues to ensure they are resolved.
* As a city administrator, I want automated routing to send reports directly to the responsible department, reducing manual triage.

### City Authorities (Departments)
* As a city department, I want to receive automated email notifications with issue details (location, image, timestamp) so my team can respond promptly.

## 2. Functional Requirements
* **Image Capture & Upload:** The system must allow users to capture and upload images of infrastructure problems via a mobile-friendly web application. Native mobile apps are out of scope.
* **Direct S3 Upload:** The frontend must use a pre-signed S3 URL to upload watermarked images directly to Amazon S3, preventing large image payloads from passing through API Gateway. After the upload completes, the frontend sends the report metadata to the backend API.
* **Metadata Extraction & Mandatory Location:** The system must use the HTML5 Geolocation API to request and capture device GPS coordinates (latitude, longitude) and timestamp. If location permission is denied, the user cannot submit the report. Latitude and longitude must always be included in the payload.
* **Image Authenticity Watermark (Anti-Abuse):** To ensure authenticity and prevent dependency loops, the frontend must generate a unique Report ID (UUID) immediately after image capture. Then, before upload, the frontend must use the HTML5 Canvas API to embed a visible watermark containing the Report ID, timestamp, latitude/longitude, and the text "Captured via Smart City AI Reporter" directly on the image. The backend receives the pre-watermarked image.
* **Image Upload Validation:** The system must validate images before processing. Allowed formats are exclusively JPG and PNG. The maximum file size is 10MB, and the minimum resolution is 400x400.
* **Duplicate Report Detection:** The backend must detect potential duplicates by checking if a report of the same issue type was submitted within a 20-meter radius over the past 2 hours, flagging or attaching it to the original report.
* **Image Spam Protection:** The backend must compute a SHA256 hash of uploaded images and reject the petition submission if the same image hash appears within a 5-minute window.
* **API Rate Limiting:** API Gateway must be configured to throttle submissions to a maximum of 10 reports per minute per IP address.
* **API Gateway CORS:** All API Gateway endpoints (`GET /upload-url`, `POST /report-issue`, `GET /issues`, `GET /issue/{id}`, `PATCH /issue/{id}/status`) must enable CORS to allow secure requests from the frontend web application domain.
* **No Authentication Requirement:** The system must NOT require login, signup, or identity verification. It is designed for frictionless public reporting.
* **Data Storage:** The system must securely store uploaded images and structured report metadata.
* **Automated Routing:** The system must identify the responsible department based on the classified issue type.
* **Email Notifications (Petition-Style):** The system must generate and send a final petition-style report email via Amazon SES to the responsible department. The email must contain the issue type, AI Confidence Score, image evidence, exact GPS coordinates, reverse geocoded address, timestamp, unique report ID, a direct S3 link to the image, and a Google Maps location link.
* **Dashboard Visualization:** The system must provide a map-based web dashboard displaying all issue reports, their statuses, and details. It must allow administrators to open the issue location directly in Google Maps navigation.
* **Report Management:** Administrators must be able to update the status of existing reports.

## 3. Non-Functional Requirements
* **Scalability:** The system must handle high volumes of concurrent reports, especially during weather events or hackathons.
* **Performance:** Image uploads and AI classification must respond quickly to provide a smooth user experience.
* **Security & Privacy:** The system must validate uploaded images, restrict file sizes, secure API endpoints, and use IAM roles for least-privilege access.
* **Reliability:** The system must ensure no reports are lost, operating with high availability.
* **Deployability:** The system must be fast and easy to deploy using infrastructure-as-code or serverless frameworks, ideal for hackathon development.

## 4. AI Requirements
* **Image Classification:** The system must analyze uploaded images to classify the infrastructure issue into predefined categories (e.g., pothole, broken streetlight, garbage accumulation, road damage, water leakage, fallen tree).
* **Confidence Scoring:** The AI must return a confidence score for its classification.
* **Threshold Validation:** Reports should maintain integrity by checking if the AI confidence score meets an acceptable threshold.
* **Classification Failure Handling:** If Amazon Bedrock fails to classify the image or returns a confidence score below the defined threshold, the system must still store the report. It must set the `issue_type` to `"manual_review_required"`, mark the report status as `"PENDING_REVIEW"`, and continue to send the petition email to the department.

## 5. AWS Service Requirements
* **AWS Region:** The system must be deployed in the **us-east-1** region (or another region that explicitly supports Amazon Bedrock) to ensure compatibility.
* **Amazon S3:** Must be used to store and serve user-uploaded images. The bucket must have CORS configured (AllowedMethod: `PUT`, AllowedHeaders: `*`, AllowedOrigin: the frontend domain, ExposedHeaders: `ETag`) to permit browser-based direct uploads using pre-signed URLs.
* **AWS Lambda:** Must execute the core backend business logic securely and without managing servers.
* **Amazon DynamoDB:** Must be used as the NoSQL database for storing report records due to its low latency and scalability.
* **Amazon SES:** Must handle the reliable delivery of automated email notifications to city departments.
* **Amazon Bedrock:** Must be integrated to provide the AI models capable of image understanding and classification.
* **Amazon API Gateway:** Must provide a secure, scalable RESTful API entry point for the frontend applications.

## 6. MCP Integration Requirement

The system must integrate at least one AWS MCP server within the Kiro development workflow.

The AWS Documentation MCP server will be used during development to enable Kiro to access official AWS documentation, SDK references, and service integration patterns.

This allows Kiro to generate more accurate AWS infrastructure code and maintain alignment with AWS best practices.
