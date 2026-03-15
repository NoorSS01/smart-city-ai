const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, GetCommand } = require('@aws-sdk/lib-dynamodb');

const dynamoDb = DynamoDBDocumentClient.from(new DynamoDBClient({}));

exports.handler = async (event) => {
    try {
        const id = event.pathParameters.id;
        const data = await dynamoDb.send(new GetCommand({
            TableName: process.env.REPORTS_TABLE_NAME,
            Key: { report_id: id }
        }));

        if (!data.Item) {
            return { 
                statusCode: 404, 
                headers: { "Access-Control-Allow-Origin": "*" }, 
                body: JSON.stringify({ message: "Not Found" }) 
            };
        }

        return {
            statusCode: 200,
            headers: { 
                "Access-Control-Allow-Origin": "*",
                "Access-Control-Allow-Methods": "GET,OPTIONS",
            },
            body: JSON.stringify(data.Item)
        };
    } catch (error) {
        console.error("Error fetching issue", error);
        return { 
            statusCode: 500, 
            headers: { "Access-Control-Allow-Origin": "*" }, 
            body: JSON.stringify({ message: "Internal Server Error" }) 
        };
    }
};
