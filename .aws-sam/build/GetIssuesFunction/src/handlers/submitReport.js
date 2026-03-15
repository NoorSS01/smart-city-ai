const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, PutCommand } = require('@aws-sdk/lib-dynamodb');
const { S3Client, GetObjectCommand } = require('@aws-sdk/client-s3');
const { classifyImage } = require('../utils/bedrockClient');
const { isDuplicate } = require('../utils/duplicateDetection');
const { computeHash } = require('../utils/imageHash');
const { GetCommand } = require('@aws-sdk/lib-dynamodb');

const dynamoDb = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const s3Client = new S3Client({});

exports.handler = async (event) => {
    const corsHeaders = {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "POST,OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token"
    };

    try {
        if (event.httpMethod === 'OPTIONS') {
            return { statusCode: 200, headers: corsHeaders, body: '' };
        }

        const body = JSON.parse(event.body);
        const { report_id, image_key, latitude, longitude, description } = body;
        
        // 1. Get image from S3 to compute hash and classification
        const getObjectParams = { Bucket: process.env.UPLOAD_BUCKET_NAME, Key: image_key };
        const s3Response = await s3Client.send(new GetObjectCommand(getObjectParams));
        const imageBytes = await s3Response.Body.transformToByteArray();
        
        // 2. Compute Hash
        const imageHash = computeHash(imageBytes);
        
        // 3. Bedrock Classification
        let classification = null;
        let aiError = null;
        try {
            classification = await classifyImage(imageBytes);
        } catch(error) {
            console.error("Bedrock classification failed:", error);
            aiError = error.message || String(error);
            classification = { recognized: false, issue_type: 'analysis_failure', confidence_score: 0, message: "System error: Unable to analyze image at this time." };
        }

        // VALIDATION: If AI does not recognize a valid infrastructure issue, reject submission
        if (classification.recognized === false || classification.issue_type === 'analysis_failure') {
            return {
                statusCode: 422,
                headers: corsHeaders,
                body: JSON.stringify({
                    report_id,
                    recognized: false,
                    message: classification.message || "Image not recognized as a valid infrastructure issue. Please retake the photo.",
                    diagnostics: aiError || "Analysis rejected by AI layer"
                })
            };
        }

        const timestamp = new Date().toISOString();
        // New two-stage status system: PENDING_EMAIL (waiting for batch) → REPORTED (email sent)
        let status = 'PENDING_EMAIL';

        // 4. Duplicate Detection
        const duplicate = await isDuplicate(classification.issue_type, latitude, longitude);
        if (duplicate) {
             status = 'DUPLICATE';
        }

        // 5. Smart Department Mapping
        let departmentEmail = "city_admin@example.com"; 
        let mappingUsed = "default_admin";

        try {
            // First: Try exact match
            const exactParams = {
                TableName: process.env.DEPARTMENTS_TABLE_NAME,
                Key: { issue_type: classification.issue_type }
            };
            const exactRes = await dynamoDb.send(new GetCommand(exactParams));
            
            if (exactRes.Item && exactRes.Item.department_email) {
                departmentEmail = exactRes.Item.department_email;
                mappingUsed = "exact_match";
            } else {
                // Second: Smart Keyword Matching (Scan as fallback)
                const scanRes = await dynamoDb.send({
                    command: "Scan", // Simple wrapper for direct lookup
                    TableName: process.env.DEPARTMENTS_TABLE_NAME
                });
                
                const aiKey = classification.issue_type.toLowerCase();
                const matchedItem = (scanRes.Items || []).find(item => {
                    const mappedKey = (item.issue_type || "").toLowerCase();
                    return mappedKey.includes(aiKey) || aiKey.includes(mappedKey);
                });

                if (matchedItem) {
                    departmentEmail = matchedItem.department_email;
                    mappingUsed = "keyword_match";
                }
            }
        } catch(e) {
            console.error("Mapping failure", e);
        }

        // 6. Store in DynamoDB with enhanced metadata
        const item = {
            report_id,
            image_key,
            latitude,
            longitude,
            description,
            issue_type: classification.issue_type,
            confidence_score: classification.confidence_score,
            summary: classification.summary || 'No summary available',
            department: mappingUsed === "exact_match" || mappingUsed === "keyword_match" ? classification.department : "Unmapped",
            department_email: departmentEmail,
            timestamp,
            status,
            image_hash: imageHash,
            ai_error: aiError
        };

        await dynamoDb.send(new PutCommand({
            TableName: process.env.REPORTS_TABLE_NAME,
            Item: item
        }));

        // 7. No immediate email - reports go to PENDING_EMAIL queue for batch processing
        // The scheduled Lambda will handle batch emails per department
        
        const googleMapsLink = `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;
        const s3Link = `https://${process.env.UPLOAD_BUCKET_NAME}.s3.amazonaws.com/${image_key}`;
        
        return {
            statusCode: 201,
            headers: corsHeaders,
            body: JSON.stringify({
                ...item,
                message: "Report submitted successfully. It will be included in the next scheduled department email batch.",
                google_maps_link: googleMapsLink,
                image_url: s3Link,
                ai_engine: "Amazon Bedrock - Claude 3 Haiku",
                mapping_mode: mappingUsed,
                diagnostics: aiError ? `Bedrock Error: ${aiError}` : "Healthy"
            })
        };
    } catch (error) {
        console.error("Error submitting report", error);
        return { 
            statusCode: 500, 
            headers: { 
                "Access-Control-Allow-Origin": "*",
                "Access-Control-Allow-Methods": "POST,OPTIONS",
                "Access-Control-Allow-Headers": "Content-Type"
            }, 
            body: JSON.stringify({ message: "Internal Server Error" }) 
        };
    }
};
