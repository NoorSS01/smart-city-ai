const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, PutCommand, ScanCommand } = require('@aws-sdk/lib-dynamodb');

const dynamoDb = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const TABLE_NAME = process.env.DEPARTMENTS_TABLE_NAME;

exports.handler = async (event) => {
    console.log("ManageDepartments EVENT:", JSON.stringify(event));
    const corsHeaders = {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token"
    };

    try {
        // Explicitly handle OPTIONS preflight
        if (event.httpMethod === 'OPTIONS') {
            return {
                statusCode: 200,
                headers: corsHeaders,
                body: ''
            };
        }

        if (event.httpMethod === 'GET') {
            const data = await dynamoDb.send(new ScanCommand({ TableName: TABLE_NAME }));
            return {
                statusCode: 200,
                headers: corsHeaders,
                body: JSON.stringify(data.Items)
            };
        } 
        
        if (event.httpMethod === 'POST') {
            const body = JSON.parse(event.body);
            const { issue_type, department_name, department_email } = body;
            
            if (!issue_type || !department_name || !department_email) {
                return {
                    statusCode: 400,
                    headers: corsHeaders,
                    body: JSON.stringify({ message: "Missing required fields" })
                };
            }

            const item = { issue_type, department_name, department_email };
            await dynamoDb.send(new PutCommand({ TableName: TABLE_NAME, Item: item }));

            return {
                statusCode: 201,
                headers: corsHeaders,
                body: JSON.stringify(item)
            };
        }

        return {
            statusCode: 405,
            headers: corsHeaders,
            body: JSON.stringify({ message: `Method ${event.httpMethod} not allowed` })
        };
    } catch (error) {
        console.error("Manage Departments Error:", error);
        return {
            statusCode: 500,
            headers: corsHeaders,
            body: JSON.stringify({ message: "Internal Server Error" })
        };
    }
};
