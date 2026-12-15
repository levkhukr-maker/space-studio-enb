import OpenAI from "openai";
import fs from "node:fs/promises";
import path from "node:path";

export default async function handler(req, res) {
    res.setHeader("Cache-Control", "no-store");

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

        if (
            safeMessages.length === 0 ||
            safeMessages[safeMessages.length - 1].role !== "user"
        ) {
            return res.status(400).json({
                error: "Please send a valid user message."
            });
        }

        const instructions = `
You are SPACE STUDIO AI.

Help users with programming, website development,
JavaScript and Minefun.io Custom Mode scripting.

GENERAL RULES:
- Give complete copy-paste-ready code when requested.
- Explain where files and code belong.
- Do not invent APIs, methods, events or parameters.
- Do not claim you tested code if you did not.

MINEFUN.IO RULES:
- Use ONLY documented methods, events and IDs.
- Use numeric block and item IDs.
- Respect the API limits.
- Do not use browser APIs, Node.js APIs or external libraries
  inside Minefun scripts.
- If something is undocumented, say so.

SAFETY:
- Do not provide instructions for real-world harm.
- Keep game mechanics fictional and age-appropriate.

MINEFUN API REFERENCE:
${minefunReference}
`;

        const client = new OpenAI({
            apiKey: process.env.OPENAI_API_KEY
        });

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
            error: "AI request failed. Check the Vercel function logs."
        });
    }
}
