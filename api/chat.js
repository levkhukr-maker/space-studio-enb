
export default async function handler(req, res) {
    res.setHeader("Cache-Control", "no-store");

    if (req.method !== "POST") {
        return res.status(405).json({
            error: "Method not allowed"
        });
    }

    const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
    const apiToken = process.env.CLOUDFLARE_API_TOKEN;

    if (!accountId || !apiToken) {
        return res.status(500).json({
            error: "Cloudflare credentials are missing."
        });
    }

    try {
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

        const referencePath = new URL(
            "../minefun-api.txt",
            import.meta.url
        );

        const fs = await import("node:fs/promises");
        const minefunReference = await fs.readFile(
            referencePath,
            "utf8"
        );

        const systemPrompt = `
You are SPACE STUDIO AI.

You help users with:
- JavaScript
- HTML and CSS
- Website development
- Programming
- Minefun.io Custom Mode scripting

RULES:
- Give complete copy-paste-ready code when requested.
- Explain exactly where code belongs.
- Never invent undocumented APIs.
- Use only documented Minefun methods and events.
- Use numeric block and item IDs.
- Do not claim code was tested if it was not.

MINEFUN API REFERENCE:
${minefunReference}
`;

        const response = await fetch(
            `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/@cf/meta/llama-3.1-8b-instruct`,
            {
                method: "POST",
                headers: {
                    "Authorization": `Bearer ${apiToken}`,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    messages: [
                        {
                            role: "system",
                            content: systemPrompt
                        },
                        ...safeMessages
                    ],
                    max_tokens: 3000
                })
            }
        );

        const data = await response.json();

        if (!response.ok || !data.success) {
            console.error("Cloudflare AI error:", data);

            return res.status(502).json({
                error: "Cloudflare AI request failed. Check Vercel logs."
            });
        }

        const answer =
            data.result?.response ||
            "No answer received.";

        return res.status(200).json({
            answer
        });

    } catch (error) {
        console.error("SPACE STUDIO error:", error);

        return res.status(500).json({
            error: "Server error. Check Vercel function logs."
        });
    }
}
