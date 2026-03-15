# Smart City AI Issue Reporter — Development Tasks

This task list is optimized for rapid hackathon development, focusing on a modular, serverless approach to quickly build a working prototype.

## Phase 1: AWS Environment Setup & Infrastructure
- [ ] **Task 1.1:** Set up an AWS Account and configure IAM roles for API Gateway, Lambda, S3, DynamoDB, SES, and Bedrock.
- [ ] **Task 1.2:** Provision an **Amazon S3** bucket for storing images and configure its CORS policy (`PUT` method, `*` headers, frontend origin, `ETag` exposed) to enable secure direct uploads.
- [ ] **Task 1.3:** Create an **Amazon DynamoDB** table named `Reports` with `report_id` as the primary key.
#Sending email is not required to implement yet or it can be done like this : after getting the output as the petition and the image it should automatically open the email app and everything should be filled in the email app and the user just has to click send.
- [ ] **Task 1.4:** Request model access in **Amazon Bedrock** (e.g., Anthropic Claude 3 Haiku/Sonnet or Titan Multimodal) in the correct AWS region. Confirm deploying in **us-east-1** (or compatible region).

## Phase 2: Backend Development (Serverless APIs)
- [ ] **Task 2.1:** Initialize a Serverless Framework or AWS SAM project for managing infrastructure-as-code and Lambda deployments.
- [ ] **Task 2.2:** Create the `GET /upload-url` Lambda function to generate a pre-signed S3 URL for frontend direct uploads.
- [ ] **Task 2.3:** Create the `POST /report-issue` Lambda function.
  - *Sub-task:* Validate the metadata and S3 image object (verify JPG/PNG format, enforce 10MB size limit, verify 400x400 minimum resolution).
  - *Sub-task:* Compute a SHA256 image hash and query DynamoDB to implement spam protection (reject identical submissions within 5 minutes).
  - *Sub-task:* Integrate the AWS SDK to call Amazon Bedrock for image classification parsing the S3 object.
  - *Sub-task:* Handle Bedrock classification failures or low confidence scores by setting the `issue_type` to `"manual_review_required"` and `status` to `"PENDING_REVIEW"`.
  - *Sub-task:* Query DynamoDB for duplicate report detection (same issue type, 20m distance, 2h window) to flag potential duplicates.
  - *Sub-task:* Implement the routing logic mapping `issue_type` to a specific department.
  - *Sub-task:* Save the complete report JSON (including fallback properties if applicable) to DynamoDB.
  - *Sub-task:* Generate a petition-style email template containing AI confidence score, all evidence, coords, and Google Maps links, and trigger Amazon SES to send it (even if classification failed).
- [ ] **Task 2.4:** Create the `GET /issues` Lambda function to fetch all reports from DynamoDB (implement basic scanning/querying).
- [ ] **Task 2.5:** Create the `PATCH /issue/{id}/status` Lambda function to update report statuses.
- [ ] **Task 2.6:** Deploy the functions and configure **Amazon API Gateway** endpoints. Enable API Gateway rate limiting (10 requests/min/IP) and explicit CORS on all endpoints.
- [ ] **Task 2.7:** Test the direct browser upload to S3 using the pre-signed URL workflow to verify CORS configurations.

## Phase 3: Citizen Mobile Web Application (Frontend)
- [ ] **Task 3.1:** Scaffold a simple React or Vanilla JS mobile-first web app.
- [ ] **Task 3.2:** Build a UI with a camera access button (HTML5 File API) or image upload input.
- [ ] **Task 3.3:** Implement HTML5 Geolocation API to capture user's latitude and longitude automatically. Enforce location permission (block submission if denied).
- [ ] **Task 3.4:** Implement frontend UUID generation for the `report_id`.
- [ ] **Task 3.5:** Implement HTML5 Canvas API image processing to render the dynamic watermark (Report ID, coordinates, timestamp, text string) directly onto the image before upload.
- [ ] **Task 3.6:** Implement frontend network request logic to fetch the pre-signed S3 URL (`GET /upload-url`) and directly upload the watermarked image to Amazon S3.
- [ ] **Task 3.7:** Create the submission form (optional description, explicitly requiring no authentication/login) and integrate it with the `POST /report-issue` API Gateway endpoint to submit image metadata.
- [ ] **Task 3.8:** Add a success screen that displays the AI-determined issue type and a confirmation message.

## Phase 4: Administrative Dashboard (Frontend)
- [ ] **Task 4.1:** Scaffold the admin dashboard page.
- [ ] **Task 4.2:** Integrate a mapping library (e.g., Leaflet, Google Maps API, or Mapbox) to display the city map.
- [ ] **Task 4.3:** Fetch data from the `GET /issues` API and plot markers on the map using the latitude and longitude fields.
- [ ] **Task 4.4:** Build a side panel or table to display a list of reports, showing `report_id`, `issue_type`, image thumbnail, and `status`.
- [ ] **Task 4.5:** Add a mechanism (e.g., dropdown) to update the status of an issue, triggering the `PATCH` API.
- [ ] **Task 4.6:** Add a UI button/link for administrators to open the issue location directly in Google Maps navigation.

## Phase 5: Integration, Testing & Polish
- [ ] **Task 5.1:** Perform end-to-end testing: Upload an image -> Check S3 -> Verify Bedrock classification -> Check DynamoDB -> Verify SES email -> View on Dashboard.
- [ ] **Task 5.2:** Handle edge cases (e.g., AI classification failure, geolocation denied by user).
- [ ] **Task 5.3:** Refine the UI/UX for the final hackathon demonstration.
- [ ] **Task 5.4:** Prepare a demo script highlighting the serverless architecture, Bedrock AI integration, and real-time dashboard updates.
- [ ] **Task 5.5:** Deploy the complete system using AWS infrastructure and verify all services are connected.
- [ ] **Task 5.6:** Prepare architecture diagram and GitHub repository with .kiro/specs directory for hackathon submission.