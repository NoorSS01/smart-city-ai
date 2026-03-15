const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, ScanCommand } = require('@aws-sdk/lib-dynamodb');

const dynamoDb = DynamoDBDocumentClient.from(new DynamoDBClient({}));

exports.handler = async (event) => {
    try {
        const data = await dynamoDb.send(new ScanCommand({
            TableName: process.env.REPORTS_TABLE_NAME
        }));

        return {
            statusCode: 200,
            headers: { 
                "Access-Control-Allow-Origin": "*",
                "Access-Control-Allow-Methods": "GET,OPTIONS",
            },
            body: JSON.stringify(data.Items)
        };
    } catch (error) {
        console.error("Error fetching issues", error);
        return { 
            statusCode: 500, 
            headers: { "Access-Control-Allow-Origin": "*" }, 
            body: JSON.stringify({ message: "Internal Server Error" }) 
        };
    }
};
