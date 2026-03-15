const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, QueryCommand, UpdateCommand, ScanCommand } = require('@aws-sdk/lib-dynamodb');
const { SESClient, SendEmailCommand } = require("@aws-sdk/client-ses");

const dynamoDb = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const sesClient = new SESClient({ region: process.env.AWS_REGION });

/**
 * Scheduled Lambda Function - Sends batch emails per department
 * Triggered by EventBridge Scheduler (weekly or bi-weekly, admin-configurable)
 * 
 * Workflow:
 * 1. Query all reports with status = 'PENDING_EMAIL'
 * 2. Group reports by department_email
 * 3. Send one consolidated email per department with all pending reports
 * 4. Update all sent reports to status = 'REPORTED'
 */
exports.handler = async (event) => {
    console.log("Batch Email Job Started:", new Date().toISOString());
    
    try {
        // 1. Query all PENDING_EMAIL reports using GSI1 (status + timestamp)
        const queryParams = {
            TableName: process.env.REPORTS_TABLE_NAME,
            IndexName: 'GSI1',
            KeyConditionExpression: '#status = :pending',
            ExpressionAttributeNames: { '#status': 'status' },
            ExpressionAttributeValues: { ':pending': 'PENDING_EMAIL' }
        };
        
        const result = await dynamoDb.send(new QueryCommand(queryParams));
        const pendingReports = result.Items || [];
        
        console.log(`Found ${pendingReports.length} pending reports`);
        
        if (pendingReports.length === 0) {
            return {
                statusCode: 200,
                body: JSON.stringify({ message: 'No pending reports to process' })
            };
        }

        // 2. Group reports by department_email
        const reportsByDepartment = {};
        for (const report of pendingReports) {
            const deptEmail = report.department_email || 'city_admin@example.com';
            if (!reportsByDepartment[deptEmail]) {
                reportsByDepartment[deptEmail] = [];
            }
            reportsByDepartment[deptEmail].push(report);
        }
        
        console.log(`Grouped into ${Object.keys(reportsByDepartment).length} departments`);
        
        // 3. Send consolidated email per department
        const emailResults = [];
        const processedReportIds = [];
        
        for (const [deptEmail, reports] of Object.entries(reportsByDepartment)) {
            try {
                const emailBody = buildConsolidatedEmail(reports);
                const departmentName = reports[0].department || 'City Administration';
                
                await sesClient.send(new SendEmailCommand({
                    Source: process.env.SES_SENDER_EMAIL || 'noreply@smartcity.gov',
                    Destination: { ToAddresses: [deptEmail] },
                    Message: {
                        Subject: { 
                            Data: `Smart City Weekly Report: ${reports.length} Infrastructure Issues - ${departmentName}` 
                        },
                        Body: {
                            Text: { Data: emailBody },
                            Html: { Data: buildHtmlEmail(reports, departmentName) }
                        }
                    }
                }));

                console.log(`✓ Email sent to ${deptEmail} with ${reports.length} reports`);
                emailResults.push({ department: deptEmail, count: reports.length, status: 'sent' });
                
                // Collect report IDs for batch status update
                processedReportIds.push(...reports.map(r => r.report_id));
                
            } catch (emailError) {
                console.error(`✗ Failed to send email to ${deptEmail}:`, emailError);
                emailResults.push({ department: deptEmail, count: reports.length, status: 'failed', error: emailError.message });
            }
        }
        
        // 4. Update all successfully processed reports to REPORTED status
        if (processedReportIds.length > 0) {
            console.log(`Updating ${processedReportIds.length} reports to REPORTED status...`);
            
            for (const reportId of processedReportIds) {
                try {
                    await dynamoDb.send(new UpdateCommand({
                        TableName: process.env.REPORTS_TABLE_NAME,
                        Key: { report_id: reportId },
                        UpdateExpression: 'SET #status = :reported, email_sent_at = :timestamp',
                        ExpressionAttributeNames: { '#status': 'status' },
                        ExpressionAttributeValues: { 
                            ':reported': 'REPORTED',
                            ':timestamp': new Date().toISOString()
                        }
                    }));
                } catch (updateError) {
                    console.error(`Failed to update report ${reportId}:`, updateError);
                }
            }
        }

        return {
            statusCode: 200,
            body: JSON.stringify({
                message: 'Batch email job completed',
                total_reports: pendingReports.length,
                departments_notified: Object.keys(reportsByDepartment).length,
                results: emailResults,
                timestamp: new Date().toISOString()
            })
        };
        
    } catch (error) {
        console.error("Batch email job failed:", error);
        return {
            statusCode: 500,
            body: JSON.stringify({ message: 'Batch email job failed', error: error.message })
        };
    }
};

/**
 * Build plain text consolidated email body
 */
function buildConsolidatedEmail(reports) {
    const header = `SMART CITY INFRASTRUCTURE REPORT
${'='.repeat(60)}

Dear Department Team,

This is your scheduled infrastructure issues report. Below are all pending issues that require your attention:

SUMMARY: ${reports.length} Total Issues
${'='.repeat(60)}

`;
    
    const reportSections = reports.map((report, index) => {
        const googleMapsLink = `https://www.google.com/maps/search/?api=1&query=${report.latitude},${report.longitude}`;
        const s3Link = `https://${process.env.UPLOAD_BUCKET_NAME}.s3.amazonaws.com/${report.image_key}`;
        
        return `
ISSUE #${index + 1}
${'-'.repeat(60)}
Report ID: ${report.report_id}
Issue Type: ${(report.issue_type || 'unknown').replace(/_/g, ' ').toUpperCase()}
AI Summary: ${report.summary || 'No summary available'}
AI Confidence: ${Math.round((report.confidence_score || 0) * 100)}%
Reported: ${new Date(report.timestamp).toLocaleString()}

Location: ${report.latitude}, ${report.longitude}
Google Maps: ${googleMapsLink}

Image Evidence: ${s3Link}

Citizen Notes: ${report.description || 'None provided'}
${'-'.repeat(60)}
`;
    }).join('\n');

    const footer = `
${'='.repeat(60)}
END OF REPORT

Please review and dispatch teams as needed. This is an automated report from the Smart City AI Issue Reporter system.

For questions, contact: city_admin@example.com
`;
    
    return header + reportSections + footer;
}

/**
 * Build HTML email for better readability
 */
function buildHtmlEmail(reports, departmentName) {
    const reportRows = reports.map((report, index) => {
        const googleMapsLink = `https://www.google.com/maps/search/?api=1&query=${report.latitude},${report.longitude}`;
        const s3Link = `https://${process.env.UPLOAD_BUCKET_NAME}.s3.amazonaws.com/${report.image_key}`;
        const issueType = (report.issue_type || 'unknown').replace(/_/g, ' ');
        
        return `
        <tr style="border-bottom: 1px solid #e5e7eb;">
            <td style="padding: 16px; text-align: center; font-weight: bold; color: #6366f1;">#${index + 1}</td>
            <td style="padding: 16px;">
                <div style="font-weight: 600; color: #1f2937; text-transform: capitalize; margin-bottom: 4px;">${issueType}</div>
                <div style="font-size: 14px; color: #6b7280;">${report.summary || 'No summary'}</div>
            </td>
            <td style="padding: 16px; text-align: center;">
                <span style="background: #dbeafe; color: #1e40af; padding: 4px 12px; border-radius: 12px; font-size: 13px; font-weight: 600;">
                    ${Math.round((report.confidence_score || 0) * 100)}%
                </span>
            </td>
            <td style="padding: 16px; font-size: 13px; color: #6b7280;">
                ${new Date(report.timestamp).toLocaleDateString()}<br/>
                ${new Date(report.timestamp).toLocaleTimeString()}
            </td>
            <td style="padding: 16px; text-align: center;">
                <a href="${googleMapsLink}" style="display: inline-block; background: #10b981; color: white; padding: 8px 16px; border-radius: 6px; text-decoration: none; font-size: 13px; font-weight: 600; margin-bottom: 4px;">📍 View Map</a><br/>
                <a href="${s3Link}" style="display: inline-block; background: #6366f1; color: white; padding: 8px 16px; border-radius: 6px; text-decoration: none; font-size: 13px; font-weight: 600;">🖼️ View Image</a>
            </td>
        </tr>
        `;
    }).join('');

    return `
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: #f3f4f6;">
    <div style="max-width: 900px; margin: 0 auto; padding: 24px;">
        <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 32px; border-radius: 12px 12px 0 0; text-align: center;">
            <h1 style="color: white; margin: 0; font-size: 28px; font-weight: 700;">🏙️ Smart City Infrastructure Report</h1>
            <p style="color: rgba(255,255,255,0.9); margin: 8px 0 0 0; font-size: 16px;">${departmentName}</p>
        </div>
        
        <div style="background: white; padding: 32px; border-radius: 0 0 12px 12px; box-shadow: 0 4px 6px rgba(0,0,0,0.1);">
            <div style="background: #f9fafb; padding: 20px; border-radius: 8px; margin-bottom: 24px; border-left: 4px solid #6366f1;">
                <h2 style="margin: 0 0 8px 0; color: #1f2937; font-size: 18px;">📊 Summary</h2>
                <p style="margin: 0; color: #6b7280; font-size: 15px;">
                    <strong style="color: #1f2937; font-size: 24px;">${reports.length}</strong> infrastructure issues require your attention
                </p>
            </div>
            
            <table style="width: 100%; border-collapse: collapse; margin-top: 24px;">
                <thead>
                    <tr style="background: #f9fafb; border-bottom: 2px solid #e5e7eb;">
                        <th style="padding: 12px; text-align: center; color: #6b7280; font-size: 13px; font-weight: 600; text-transform: uppercase;">#</th>
                        <th style="padding: 12px; text-align: left; color: #6b7280; font-size: 13px; font-weight: 600; text-transform: uppercase;">Issue Details</th>
                        <th style="padding: 12px; text-align: center; color: #6b7280; font-size: 13px; font-weight: 600; text-transform: uppercase;">Confidence</th>
                        <th style="padding: 12px; text-align: center; color: #6b7280; font-size: 13px; font-weight: 600; text-transform: uppercase;">Reported</th>
                        <th style="padding: 12px; text-align: center; color: #6b7280; font-size: 13px; font-weight: 600; text-transform: uppercase;">Actions</th>
                    </tr>
                </thead>
                <tbody>
                    ${reportRows}
                </tbody>
            </table>
            
            <div style="margin-top: 32px; padding-top: 24px; border-top: 1px solid #e5e7eb; text-align: center; color: #6b7280; font-size: 13px;">
                <p style="margin: 0;">This is an automated report from the <strong>Smart City AI Issue Reporter</strong> system.</p>
                <p style="margin: 8px 0 0 0;">For questions, contact: <a href="mailto:city_admin@example.com" style="color: #6366f1; text-decoration: none;">city_admin@example.com</a></p>
            </div>
        </div>
    </div>
</body>
</html>
    `;
}
