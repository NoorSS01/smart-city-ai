const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const crypto = require('crypto');

const s3Client = new S3Client({});

exports.handler = async (event) => {
    const corsHeaders = {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET,OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token"
    };

    try {
        if (event.httpMethod === 'OPTIONS') {
            return { statusCode: 200, headers: corsHeaders, body: '' };
        }

        const reportId = crypto.randomUUID();
        const imageKey = `reports/${reportId}.jpg`;
        
        const command = new PutObjectCommand({
            Bucket: process.env.UPLOAD_BUCKET_NAME,
            Key: imageKey,
            ContentType: 'image/jpeg'
        });

        const uploadUrl = await getSignedUrl(s3Client, command, { expiresIn: 3600 });

        return {
            statusCode: 200,
            headers: corsHeaders,
            body: JSON.stringify({
                upload_url: uploadUrl,
                image_key: imageKey,
                report_id: reportId
            })
        };
    } catch (error) {
        console.error("Error generating pre-signed URL", error);
        return {
            statusCode: 500,
            headers: corsHeaders,
            body: JSON.stringify({ message: "Internal Server Error" })
        };
    }
};
