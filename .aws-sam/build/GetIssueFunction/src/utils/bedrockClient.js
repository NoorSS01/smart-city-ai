const { BedrockRuntimeClient, InvokeModelCommand } = require("@aws-sdk/client-bedrock-runtime");

const client = new BedrockRuntimeClient({ region: process.env.AWS_REGION });

exports.classifyImage = async (imageBytes) => {
    console.log("Invoking Amazon Nova Lite v2.0...");

    // Strict Amazon Nova Lite v1.0 payload for InvokeModel
    const payload = {
        system: [
            {
                text: "You are the Intelligence Layer for a Smart City Infrastructure System. Analyze this image to identify specific infrastructure issues: [pothole, broken_streetlight, garbage_accumulation, road_damage, water_leakage, fallen_tree]. Respond ONLY with a JSON object."
            }
        ],
        messages: [
            {
                role: "user",
                content: [
                    {
                        image: {
                            format: "jpeg",
                            source: {
                                bytes: Buffer.from(imageBytes).toString('base64')
                            }
                        }
                    },
                    {
                        text: "Analyze this image. Respond ONLY with a JSON object in this strict format:\n{\n  \"recognized\": boolean,\n  \"issue_type\": \"detected_type_from_list_or_other\",\n  \"confidence_score\": 0.XXXX,\n  \"summary\": \"A professional one-line summary for city maintenance crews\",\n  \"message\": \"Detailed feedback if recognized is false (e.g., 'Image is too blurry' or 'Not a recognized infrastructure issue')\"\n}\n\nIf the image is not a clear urban infrastructure issue from the list, set 'recognized' to false."
                    }
                ]
            }
        ]
    };

    const command = new InvokeModelCommand({
        modelId: process.env.BEDROCK_MODEL_ID || "us.amazon.nova-2-lite-v1:0",
        contentType: "application/json",
        accept: "application/json",
        body: JSON.stringify(payload)
    });

    const response = await client.send(command);
    const resultBody = JSON.parse(new TextDecoder().decode(response.body));
    
    // For Nova via InvokeModel, result is usually in output.message.content[0].text
    const classificationStr = resultBody.output.message.content[0].text;
    
    // Clean the string in case Bedrock adds markdown formatting
    const cleanedJson = classificationStr.replace(/```json/g, "").replace(/```/g, "").trim();
    const result = JSON.parse(cleanedJson);
    
    console.log("v2.0 AI Classification:", JSON.stringify(result));
    return result;
};
