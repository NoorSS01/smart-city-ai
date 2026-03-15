const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, PutCommand, GetCommand } = require('@aws-sdk/lib-dynamodb');
const { SchedulerClient, UpdateScheduleCommand, GetScheduleCommand } = require('@aws-sdk/client-scheduler');

const dynamoDb = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const schedulerClient = new SchedulerClient({ region: process.env.AWS_REGION });

/**
 * Admin API to manage batch email schedule configuration
 * 
 * GET /scheduler-config - Get current schedule configuration
 * POST /scheduler-config - Update schedule configuration
 * 
 * Schedule format examples:
 * - Weekly: "cron(0 9 * * MON *)" - Every Monday at 9 AM
 * - Bi-weekly: "rate(14 days)" - Every 14 days
 * - Custom: "cron(0 14 * * FRI *)" - Every Friday at 2 PM
 */
exports.handler = async (event) => {
    const corsHeaders = {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token"
    };

    try {
        if (event.httpMethod === 'OPTIONS') {
            return { statusCode: 200, headers: corsHeaders, body: '' };
        }

        if (event.httpMethod === 'GET') {
            // Get current schedule configuration
            try {
                const scheduleData = await schedulerClient.send(new GetScheduleCommand({
                    Name: process.env.BATCH_EMAIL_SCHEDULE_NAME || 'smart-city-batch-email-schedule'
                }));

                return {
                    statusCode: 200,
                    headers: corsHeaders,
                    body: JSON.stringify({
                        schedule_expression: scheduleData.ScheduleExpression,
                        state: scheduleData.State,
                        description: scheduleData.Description,
                        timezone: scheduleData.ScheduleExpressionTimezone || 'UTC'
                    })
                };
            } catch (error) {
                console.error("Error fetching schedule:", error);
                return {
                    statusCode: 404,
                    headers: corsHeaders,
                    body: JSON.stringify({ message: "Schedule not found or not yet created" })
                };
            }
        }

        if (event.httpMethod === 'POST') {
            const body = JSON.parse(event.body);
            const { frequency, day_of_week, time, timezone } = body;
            
            // Validate inputs
            if (!frequency || !time) {
                return {
                    statusCode: 400,
                    headers: corsHeaders,
                    body: JSON.stringify({ message: "Missing required fields: frequency, time" })
                };
            }

            // Build cron expression based on frequency
            let scheduleExpression;
            const [hour, minute] = time.split(':');
            
            if (frequency === 'weekly') {
                const dayMap = {
                    'monday': 'MON', 'tuesday': 'TUE', 'wednesday': 'WED',
                    'thursday': 'THU', 'friday': 'FRI', 'saturday': 'SAT', 'sunday': 'SUN'
                };
                const cronDay = dayMap[day_of_week?.toLowerCase()] || 'MON';
                scheduleExpression = `cron(${minute} ${hour} ? * ${cronDay} *)`;
            } else if (frequency === 'biweekly') {
                scheduleExpression = `rate(14 days)`;
            } else {
                return {
                    statusCode: 400,
                    headers: corsHeaders,
                    body: JSON.stringify({ message: "Invalid frequency. Use 'weekly' or 'biweekly'" })
                };
            }

            // Update EventBridge Scheduler
            try {
                await schedulerClient.send(new UpdateScheduleCommand({
                    Name: process.env.BATCH_EMAIL_SCHEDULE_NAME || 'smart-city-batch-email-schedule',
                    ScheduleExpression: scheduleExpression,
                    ScheduleExpressionTimezone: timezone || 'UTC',
                    FlexibleTimeWindow: { Mode: 'OFF' },
                    Target: {
                        Arn: process.env.BATCH_EMAIL_LAMBDA_ARN,
                        RoleArn: process.env.SCHEDULER_ROLE_ARN,
                        RetryPolicy: {
                            MaximumRetryAttempts: 2,
                            MaximumEventAge: 3600
                        }
                    },
                    State: 'ENABLED',
                    Description: `Batch email schedule: ${frequency} at ${time} ${timezone || 'UTC'}`
                }));

                // Store configuration in DynamoDB for reference
                await dynamoDb.send(new PutCommand({
                    TableName: process.env.CONFIG_TABLE_NAME || 'SmartCityConfig',
                    Item: {
                        config_key: 'batch_email_schedule',
                        frequency,
                        day_of_week: day_of_week || 'N/A',
                        time,
                        timezone: timezone || 'UTC',
                        schedule_expression: scheduleExpression,
                        updated_at: new Date().toISOString()
                    }
                }));

                return {
                    statusCode: 200,
                    headers: corsHeaders,
                    body: JSON.stringify({
                        message: 'Schedule updated successfully',
                        schedule_expression: scheduleExpression,
                        frequency,
                        time,
                        timezone: timezone || 'UTC'
                    })
                };
            } catch (error) {
                console.error("Error updating schedule:", error);
                return {
                    statusCode: 500,
                    headers: corsHeaders,
                    body: JSON.stringify({ message: "Failed to update schedule", error: error.message })
                };
            }
        }

        return {
            statusCode: 405,
            headers: corsHeaders,
            body: JSON.stringify({ message: `Method ${event.httpMethod} not allowed` })
        };
    } catch (error) {
        console.error("Scheduler management error:", error);
        return {
            statusCode: 500,
            headers: corsHeaders,
            body: JSON.stringify({ message: "Internal Server Error" })
        };
    }
};
