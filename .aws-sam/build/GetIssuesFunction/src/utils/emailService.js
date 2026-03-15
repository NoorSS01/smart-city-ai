const { SESClient, SendEmailCommand } = require("@aws-sdk/client-ses");

const sesClient = new SESClient({ region: process.env.AWS_REGION });

exports.sendPetitionEmail = async (reportData) => {
    // The subject and body structure based on `requirements.md` specifications
    const params = {
        Destination: {
            ToAddresses: [process.env.SES_SENDER_EMAIL] // Target verified email for the sandbox environment
        },
        Message: {
            Body: {
                Text: {
                    Data: `A new infrastructure issue petition has been reported.
                    
Report ID: ${reportData.report_id}
Issue Type: ${reportData.issue_type}
AI Confidence Score: ${reportData.confidence_score}%
Timestamp: ${reportData.timestamp}

Location Coordinates: ${reportData.latitude}, ${reportData.longitude}
Google Maps Link: https://www.google.com/maps?q=${reportData.latitude},${reportData.longitude}

Image Evidence (S3 URL): https://${process.env.UPLOAD_BUCKET_NAME}.s3.${process.env.AWS_REGION}.amazonaws.com/${reportData.image_key}

Department Assigned: ${reportData.department}
User Description: ${reportData.description || 'N/A'}`
                }
            },
            Subject: {
                Data: `Smart City Petition: ${reportData.issue_type} Reported`
            }
        },
        Source: process.env.SES_SENDER_EMAIL,
    };

    try {
        await sesClient.send(new SendEmailCommand(params));
        console.log("Petition email sent successfully.");
    } catch (error) {
        console.error("Error sending email via SES", error);
    }
};
