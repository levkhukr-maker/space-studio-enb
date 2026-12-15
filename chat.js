
import OpenAI from "openai";
import fs from "node:fs/promises";
import path from "node:path";

const client = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY
});

export default async function handler(req, res) {
    if (req.method !== "POST") {
        return res.status(405).json({
            error: "Method not allowed"
        });
    }

    if (!process.env.OPENAI_API_KEY) {
        return res.status(500).json({
            error: "OPENAI_API_KEY is not configured."
        });
    }

    try {
        const referencePath = path.join(
            process.cwd(),
            "minefun-api.txt"
        );

        const minefunReference = await fs.readFile(
            referencePath,
            "utf8"
        );

        const messages = req.body?.messages;

        if (!Array.isArray(messages) || messages.length === 0) {
            return res.status(400).json({
                error: "Messages are required."
            });
        }

        const safeMessages = messages
            .filter(message =>
                message &&
                ["user", "assistant"].includes(message.role) &&
                typeof message.content === "string"
            )
            .slice(-12)
            .map(message => ({
                role: message.role,
                content: message.content.slice(0, 12000)
            }));

        if (safeMessages.length === 0) {
            return res.status(400).json({
                error: "No valid messages."
            });
        }

        const instructions = `
You are SPACE STUDIO AI.

Help users with programming, website development,
JavaScript and Minefun.io Custom Mode scripting.

When writing Minefun.io scripts:
- Use ONLY methods and events documented in the API reference below.
- Never invent API methods, events or properties.
- Use numeric IDs for blocks and items.
- Give complete copy-paste scripts.
- Explain where the code should be placed.
- If something is not documented, say so.
- Prefer simple, clear explanations.

For other programming tasks, provide complete and
working code when possible.

MINEFUN API REFERENCE:

${minefunReference}
`;

        const result = await client.responses.create({
            model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
            instructions,
            input: safeMessages,
            max_output_tokens: 3500,
            store: false
        });

        return res.status(200).json({
            answer: result.output_text || "No answer received."
        });

    } catch (error) {
        console.error("SPACE STUDIO AI error:", error);

        return res.status(500).json({
            error: "AI server error: " + error.message
        });
    }
}
