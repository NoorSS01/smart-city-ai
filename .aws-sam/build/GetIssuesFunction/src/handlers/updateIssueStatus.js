const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, UpdateCommand } = require('@aws-sdk/lib-dynamodb');

const dynamoDb = DynamoDBDocumentClient.from(new DynamoDBClient({}));

exports.handler = async (event) => {
    try {
        const id = event.pathParameters.id;
        const body = JSON.parse(event.body);
        const { status } = body;

        await dynamoDb.send(new UpdateCommand({
            TableName: process.env.REPORTS_TABLE_NAME,
            Key: { report_id: id },
            UpdateExpression: "set #status = :s",
            ExpressionAttributeNames: { "#status": "status" },
            ExpressionAttributeValues: { ":s": status },
            ReturnValues: "UPDATED_NEW"
        }));

        return {
            statusCode: 200,
            headers: { 
                "Access-Control-Allow-Origin": "*",
                "Access-Control-Allow-Methods": "PATCH,OPTIONS",
            },
            body: JSON.stringify({ message: "Status updated successfully", status })
        };
    } catch (error) {
        console.error("Error updating issue status", error);
        return { 
            statusCode: 500, 
            headers: { "Access-Control-Allow-Origin": "*" }, 
            body: JSON.stringify({ message: "Internal Server Error" }) 
        };
    }
};
